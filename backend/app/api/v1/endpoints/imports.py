from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.asset import Asset as AssetModel
from app.models.transaction import Transaction as TransactionModel
from app.models.user import User
from app.services.csv_parser import (
    parse_file, generic_template_csv,
    parse_bank_statement, bank_statement_template_csv,
    _BANK_FORMAT_LABELS,
)
from app.services.category_matcher import match_category_detailed, get_or_create_category

router = APIRouter()


# ---------------------------------------------------------------------------
# Portfolio / Asset import
# ---------------------------------------------------------------------------

@router.get("/template", response_class=PlainTextResponse)
def download_template():
    """Return the FinVaulty generic CSV import template."""
    content = generic_template_csv()
    return PlainTextResponse(
        content=content,
        headers={"Content-Disposition": "attachment; filename=finvaulty_import_template.csv"},
    )


@router.post("/preview")
async def preview_import(file: UploadFile = File(...)):
    """
    Parse uploaded CSV/Excel and return the first 20 rows for user review.
    Nothing is persisted yet.
    """
    content = await file.read()
    try:
        fmt, rows = parse_file(content, file.filename or "upload.csv")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "format": fmt,
        "total_rows": len(rows),
        "preview": rows[:20],
    }


@router.post("/confirm", status_code=status.HTTP_201_CREATED)
async def confirm_import(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Parse uploaded file and persist all valid rows as Asset records.
    Skips rows with missing name.
    """
    content = await file.read()
    try:
        fmt, rows = parse_file(content, file.filename or "upload.csv")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    created: List[Dict[str, Any]] = []
    skipped = 0

    for row in rows:
        name = (row.get("name") or "").strip()
        if not name:
            skipped += 1
            continue

        asset = AssetModel(
            user_id=current_user.id,
            name=name,
            asset_class=row.get("asset_class") or "other",
            symbol=row.get("symbol") or None,
            exchange=row.get("exchange") or None,
            quantity=row.get("quantity"),
            buy_price=row.get("buy_price"),
            buy_date=row.get("buy_date"),
            manual_value=row.get("manual_value"),
            notes=row.get("notes") or None,
            created_at=datetime.utcnow(),
        )
        db.add(asset)
        created.append({"name": name, "asset_class": asset.asset_class})

    db.commit()

    return {
        "format": fmt,
        "imported": len(created),
        "skipped": skipped,
        "assets": created,
    }


# ---------------------------------------------------------------------------
# Bank statement → transactions import
# ---------------------------------------------------------------------------

class ImportRow(BaseModel):
    date: str
    description: Optional[str] = None
    amount: float
    type: str          # "income" | "expense"
    category: str = "Others"


class BankImportPayload(BaseModel):
    bank: str = "generic_bank"
    rows: List[ImportRow]


@router.get("/bank-template", response_class=PlainTextResponse)
def download_bank_template():
    """Return the FinVaulty generic bank statement CSV template."""
    content = bank_statement_template_csv()
    return PlainTextResponse(
        content=content,
        headers={"Content-Disposition": "attachment; filename=finvaulty_bank_template.csv"},
    )


@router.post("/transactions/preview")
async def preview_bank_import(file: UploadFile = File(...)):
    """
    Parse an uploaded bank statement CSV/Excel and return ALL rows with
    auto-detected categories. Nothing is persisted yet.
    """
    content = await file.read()
    try:
        bank, rows = parse_bank_statement(content, file.filename or "statement.csv")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    # Annotate every row with category + confidence signal from the matcher
    counts = {"high": 0, "medium": 0, "low": 0, "unmatched": 0}
    for row in rows:
        result = match_category_detailed(row.get("description", ""), row.get("type"))
        row["category"]   = result["category"]
        row["confidence"] = result["confidence"]
        row["keyword"]    = result["keyword"]
        counts[result["confidence"]] += 1

    return {
        "bank": bank,
        "bank_label": _BANK_FORMAT_LABELS.get(bank, bank),
        "total_rows": len(rows),
        "rows": rows,
        "category_stats": counts,
    }


@router.post("/transactions/confirm", status_code=status.HTTP_201_CREATED)
def confirm_bank_import(
    payload: BankImportPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Persist user-reviewed transaction rows (with possibly edited categories).
    Accepts JSON body so the frontend can send back modified categories.
    """
    imported = 0
    skipped = 0
    cat_cache: Dict[str, Any] = {}  # name → Category obj; avoids duplicate flush per batch

    for row in payload.rows:
        try:
            cat_name = row.category.strip() or "Others"
            if cat_name not in cat_cache:
                cat_cache[cat_name] = get_or_create_category(db, cat_name, row.type, user_id=current_user.id)
            cat = cat_cache[cat_name]

            tx = TransactionModel(
                user_id=current_user.id,
                timestamp=datetime.strptime(row.date, "%Y-%m-%d"),
                type=row.type,
                amount=row.amount,
                description=row.description or None,
                category_id=cat.id,
            )
            db.add(tx)
            imported += 1
        except Exception:
            skipped += 1

    db.commit()

    return {
        "bank": payload.bank,
        "bank_label": _BANK_FORMAT_LABELS.get(payload.bank, payload.bank),
        "imported": imported,
        "skipped": skipped,
    }
