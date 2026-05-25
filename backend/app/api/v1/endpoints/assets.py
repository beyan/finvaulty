from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.asset import Asset as AssetModel, ASSET_CLASS_LABELS, PRICEABLE_CLASSES
from app.models.target_allocation import TargetAllocation as TargetAllocationModel
from app.models.user import User
from app.schemas.asset import Asset, AssetCreate, AssetUpdate
from app.services.pricing import bulk_refresh
from app.services.recurring import RECURRING_CLASSES, DEFAULT_RATES, recalculate_all


# ── Pydantic helpers for target allocation ───────────────────────────────────

class TargetAllocationItem(BaseModel):
    asset_class: str
    target_pct: float

router = APIRouter()


def _serialize(obj: AssetModel) -> Dict[str, Any]:
    return Asset.from_orm_with_computed(obj).model_dump()


# ---------------------------------------------------------------------------
# Fixed-path routes MUST come before /{asset_id} — otherwise FastAPI matches
# "classes", "prices", "summary" as integer IDs and returns 422.
# ---------------------------------------------------------------------------

@router.get("/", response_model=List[Dict])
def list_assets(
    asset_class: Optional[str] = Query(None),
    active_only: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(AssetModel).filter(AssetModel.user_id == current_user.id)
    if active_only:
        q = q.filter(AssetModel.is_active == True)
    if asset_class:
        q = q.filter(AssetModel.asset_class == asset_class)
    assets = q.order_by(AssetModel.asset_class, AssetModel.name).all()
    return [_serialize(a) for a in assets]


@router.get("/classes")
def list_asset_classes():
    return [
        {
            "key": k,
            "label": v,
            "priceable": k in PRICEABLE_CLASSES,
            "recurring": k in RECURRING_CLASSES,
            "default_rate": DEFAULT_RATES.get(k),
        }
        for k, v in ASSET_CLASS_LABELS.items()
    ]


@router.post("/recurring/recalculate")
def recalculate_recurring(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Recalculate manual_value for all active recurring assets using SIP FV formula."""
    result = recalculate_all(db, user_id=current_user.id)
    return result


@router.post("/prices/refresh")
async def refresh_prices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch live prices for all priceable assets and update them in DB."""
    priceable = (
        db.query(AssetModel)
        .filter(
            AssetModel.user_id == current_user.id,
            AssetModel.is_active == True,
            AssetModel.asset_class.in_(list(PRICEABLE_CLASSES.keys())),
            AssetModel.symbol != None,
        )
        .all()
    )

    if not priceable:
        return {"updated": 0, "total": 0, "skipped": 0}

    price_map = await bulk_refresh(priceable)

    updated = 0
    for asset in priceable:
        new_price = price_map.get(asset.id)
        if new_price is not None:
            asset.current_price = new_price
            asset.price_last_updated = datetime.utcnow()
            updated += 1

    db.commit()
    skipped = len(priceable) - updated
    return {"updated": updated, "total": len(priceable), "skipped": skipped}


@router.get("/summary/by-class")
def net_worth_by_class(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    assets = db.query(AssetModel).filter(AssetModel.user_id == current_user.id, AssetModel.is_active == True).all()
    groups: Dict[str, Dict] = {}
    for a in assets:
        cls = a.asset_class
        if cls not in groups:
            groups[cls] = {
                "asset_class": cls,
                "label": ASSET_CLASS_LABELS.get(cls, cls),
                "current_value": 0.0,
                "invested_value": 0.0,
                "count": 0,
            }
        groups[cls]["current_value"] += a.current_value
        groups[cls]["invested_value"] += a.invested_value
        groups[cls]["count"] += 1

    result = list(groups.values())
    result.sort(key=lambda x: x["current_value"], reverse=True)
    return result


# ---------------------------------------------------------------------------
# Target allocation CRUD + rebalance advisor
# ---------------------------------------------------------------------------

@router.get("/target-allocation", response_model=List[TargetAllocationItem])
def get_target_allocation(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return user-defined target allocation rows."""
    rows = db.query(TargetAllocationModel).filter(TargetAllocationModel.user_id == current_user.id).all()
    return [{"asset_class": r.asset_class, "target_pct": r.target_pct} for r in rows]


@router.put("/target-allocation", response_model=List[TargetAllocationItem])
def set_target_allocation(
    payload: List[TargetAllocationItem],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Full-replace the target allocation for this user.
    Skips rows with target_pct <= 0 (treat as "remove this class").
    """
    db.query(TargetAllocationModel).filter(TargetAllocationModel.user_id == current_user.id).delete()
    for item in payload:
        if item.target_pct > 0:
            db.add(TargetAllocationModel(
                user_id=current_user.id,
                asset_class=item.asset_class,
                target_pct=item.target_pct,
            ))
    db.commit()
    rows = db.query(TargetAllocationModel).filter(TargetAllocationModel.user_id == current_user.id).all()
    return [{"asset_class": r.asset_class, "target_pct": r.target_pct} for r in rows]


@router.get("/rebalance")
def rebalance_advisor(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Compare actual portfolio allocation to user-defined targets and return
    per-class drift + buy/sell action amounts.

    Response shape:
        total_value    : float
        allocated_pct  : float   — sum of all target_pct values
        items          : list of {
            asset_class, label, current_value, actual_pct,
            target_pct | None, drift_pct | None,
            action ("buy" | "sell" | "hold"), action_amount,
            has_target
        }
    Items are sorted: classes with targets first (by |drift| desc), then
    untracked classes by current_value desc.
    """
    # ── 1. Actual allocation ─────────────────────────────────────────────────
    assets = db.query(AssetModel).filter(AssetModel.user_id == current_user.id, AssetModel.is_active == True).all()
    class_values: Dict[str, float] = {}
    for a in assets:
        class_values[a.asset_class] = class_values.get(a.asset_class, 0.0) + a.current_value

    total_value = sum(class_values.values())

    # ── 2. Target allocation ─────────────────────────────────────────────────
    targets: Dict[str, float] = {
        r.asset_class: r.target_pct
        for r in db.query(TargetAllocationModel).filter(TargetAllocationModel.user_id == current_user.id).all()
    }

    # ── 3. Union of all relevant classes ────────────────────────────────────
    all_classes = set(class_values.keys()) | set(targets.keys())

    items_with_target = []
    items_without_target = []

    for cls in all_classes:
        current_value = class_values.get(cls, 0.0)
        actual_pct    = (current_value / total_value * 100) if total_value > 0 else 0.0
        target_pct    = targets.get(cls)
        label         = ASSET_CLASS_LABELS.get(cls, cls)

        if target_pct is not None:
            drift_pct    = round(actual_pct - target_pct, 2)
            target_value = total_value * target_pct / 100
            raw_action   = target_value - current_value   # + = need to buy

            if abs(raw_action) < 100:                     # ignore sub-₹100 noise
                action, action_amount = "hold", 0.0
            elif raw_action > 0:
                action, action_amount = "buy", round(raw_action, 2)
            else:
                action, action_amount = "sell", round(abs(raw_action), 2)

            items_with_target.append({
                "asset_class": cls,
                "label":        label,
                "current_value": round(current_value, 2),
                "actual_pct":   round(actual_pct, 2),
                "target_pct":   target_pct,
                "drift_pct":    drift_pct,
                "action":       action,
                "action_amount": action_amount,
                "has_target":   True,
            })
        else:
            items_without_target.append({
                "asset_class": cls,
                "label":        label,
                "current_value": round(current_value, 2),
                "actual_pct":   round(actual_pct, 2),
                "target_pct":   None,
                "drift_pct":    None,
                "action":       "hold",
                "action_amount": 0.0,
                "has_target":   False,
            })

    # Sort: targeted classes by abs(drift) desc, untracked by value desc
    items_with_target.sort(key=lambda x: abs(x["drift_pct"]), reverse=True)
    items_without_target.sort(key=lambda x: x["current_value"], reverse=True)

    return {
        "total_value":   round(total_value, 2),
        "allocated_pct": round(sum(targets.values()), 2),
        "items":         items_with_target + items_without_target,
    }


# ---------------------------------------------------------------------------
# Parameterised routes (after all fixed-path routes)
# ---------------------------------------------------------------------------

@router.get("/{asset_id}", response_model=Dict)
def get_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(AssetModel).filter(AssetModel.id == asset_id, AssetModel.user_id == current_user.id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    return _serialize(asset)


@router.post("/", response_model=Dict, status_code=status.HTTP_201_CREATED)
def create_asset(
    payload: AssetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = AssetModel(user_id=current_user.id, **payload.model_dump())
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return _serialize(asset)


@router.put("/{asset_id}", response_model=Dict)
def update_asset(
    asset_id: int,
    payload: AssetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(AssetModel).filter(AssetModel.id == asset_id, AssetModel.user_id == current_user.id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(asset, field, value)
    db.commit()
    db.refresh(asset)
    return _serialize(asset)


@router.delete("/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(AssetModel).filter(AssetModel.id == asset_id, AssetModel.user_id == current_user.id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    db.delete(asset)
    db.commit()
