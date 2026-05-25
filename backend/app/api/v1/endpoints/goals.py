from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.asset import Asset as AssetModel
from app.models.goal import Goal as GoalModel, GoalAssetLink
from app.models.user import User
from app.schemas.goal import Goal, GoalCreate, GoalUpdate, GoalLinkRequest, GoalAssetLinkIn

router = APIRouter()


def _serialize_goal(goal: GoalModel) -> Dict[str, Any]:
    adj_target = goal.inflation_adjusted_target()

    linked = []
    for link in goal.linked_assets:
        if not link.asset:
            continue
        alloc_pct = link.allocation_pct if link.allocation_pct is not None else 100.0
        full_value = link.asset.current_value
        allocated = round(full_value * alloc_pct / 100.0, 2)
        linked.append({
            "id": link.id,
            "asset_id": link.asset_id,
            "asset_name": link.asset.name,
            "asset_class": link.asset.asset_class,
            "symbol": link.asset.symbol,
            "current_value": round(full_value, 2),
            "allocation_pct": alloc_pct,
            "allocated_value": allocated,
        })

    saved = sum(l["allocated_value"] for l in linked)
    progress = (saved / adj_target * 100) if adj_target > 0 else 0.0

    return {
        "id": goal.id,
        "name": goal.name,
        "description": goal.description,
        "target_amount": goal.target_amount,
        "target_date": goal.target_date,
        "inflation_rate": goal.inflation_rate,
        "icon": goal.icon,
        "color": goal.color,
        "created_at": goal.created_at,
        "inflation_adjusted_target": round(adj_target, 2),
        "current_saved": round(saved, 2),
        "progress_pct": round(min(progress, 100), 2),
        "linked_assets": linked,
    }


@router.get("/", response_model=List[Dict])
def list_goals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goals = (
        db.query(GoalModel)
        .filter(GoalModel.user_id == current_user.id)
        .order_by(GoalModel.created_at.desc())
        .all()
    )
    return [_serialize_goal(g) for g in goals]


@router.get("/{goal_id}", response_model=Dict)
def get_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goal = db.query(GoalModel).filter(GoalModel.id == goal_id, GoalModel.user_id == current_user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    return _serialize_goal(goal)


@router.post("/", response_model=Dict, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goal = GoalModel(user_id=current_user.id, **payload.model_dump())
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _serialize_goal(goal)


@router.put("/{goal_id}", response_model=Dict)
def update_goal(
    goal_id: int,
    payload: GoalUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goal = db.query(GoalModel).filter(GoalModel.id == goal_id, GoalModel.user_id == current_user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(goal, field, value)
    db.commit()
    db.refresh(goal)
    return _serialize_goal(goal)


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    goal = db.query(GoalModel).filter(GoalModel.id == goal_id, GoalModel.user_id == current_user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    db.delete(goal)
    db.commit()


# ---------------------------------------------------------------------------
# Asset linking
# ---------------------------------------------------------------------------

@router.put("/{goal_id}/assets")
def set_goal_assets(
    goal_id: int,
    payload: GoalLinkRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Replace all asset links for a goal.

    Accepts:
      { "links": [{"asset_id": 1, "allocation_pct": 50}, ...] }
    or legacy format:
      { "asset_ids": [1, 2, 3] }   ← treated as 100% allocation each
    """
    goal = db.query(GoalModel).filter(GoalModel.id == goal_id, GoalModel.user_id == current_user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")

    # Normalise: build a list of GoalAssetLinkIn regardless of input format
    if payload.links:
        link_items = payload.links
    elif payload.asset_ids is not None:
        link_items = [GoalAssetLinkIn(asset_id=aid, allocation_pct=100.0) for aid in payload.asset_ids]
    else:
        link_items = []

    # Validate asset IDs — must belong to this user
    for item in link_items:
        if not db.query(AssetModel).filter(AssetModel.id == item.asset_id, AssetModel.user_id == current_user.id).first():
            raise HTTPException(status_code=404, detail=f"Asset {item.asset_id} not found")
        if not (0 < item.allocation_pct <= 100):
            raise HTTPException(status_code=422, detail=f"allocation_pct must be 1–100 (got {item.allocation_pct})")

    # Replace links
    db.query(GoalAssetLink).filter(GoalAssetLink.goal_id == goal_id).delete()
    for item in link_items:
        db.add(GoalAssetLink(
            goal_id=goal_id,
            asset_id=item.asset_id,
            allocation_pct=item.allocation_pct,
        ))

    db.commit()
    db.refresh(goal)
    return _serialize_goal(goal)
