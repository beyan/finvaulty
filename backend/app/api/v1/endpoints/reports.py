from datetime import date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.report import FinancialReport as ReportModel
from app.models.user import User
from app.schemas.report import ReportSummary, ReportDetail, ReportGenerateRequest, PeriodComparison
from app.services.snapshot import build_snapshot

router = APIRouter()


def _to_summary(r: ReportModel) -> Dict[str, Any]:
    return {
        "id": r.id,
        "report_date": r.report_date.isoformat(),
        "generated_at": r.generated_at.isoformat(),
        "net_worth": r.net_worth,
        "total_asset_value": r.total_asset_value,
        "cash_balance": r.cash_balance,
        "total_invested": r.total_invested,
        "total_pnl": r.total_pnl,
        "total_pnl_pct": r.total_pnl_pct,
        "month_income": r.month_income,
        "month_expense": r.month_expense,
        "savings_rate": r.savings_rate,
        "note": r.note,
    }


def _to_detail(r: ReportModel) -> Dict[str, Any]:
    d = _to_summary(r)
    d["allocation"] = r.allocation
    d["top_assets"] = r.top_assets
    d["goals"] = r.goals
    d["expenses_by_category"] = r.expenses_by_category
    return d


# ── Generate ──────────────────────────────────────────────────────────────────

@router.post("/generate")
def generate_report(
    payload: ReportGenerateRequest = ReportGenerateRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Capture a full snapshot of the current financial state and store it."""
    report = build_snapshot(db, note=payload.note, user_id=current_user.id)
    return _to_detail(report)


# ── Auto-snapshot (called silently on dashboard load once per day) ─────────────

@router.post("/auto")
def auto_snapshot(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate a snapshot only if one doesn't already exist for today."""
    today = date.today()
    existing = (
        db.query(ReportModel)
        .filter(ReportModel.report_date == today, ReportModel.user_id == current_user.id)
        .first()
    )
    if existing:
        return {"created": False, "id": existing.id}

    report = build_snapshot(db, user_id=current_user.id)
    return {"created": True, "id": report.id}


# ── List / timeline ────────────────────────────────────────────────────────────

@router.get("/")
def list_reports(
    limit: int = Query(50, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[Dict[str, Any]]:
    rows = (
        db.query(ReportModel)
        .filter(ReportModel.user_id == current_user.id)
        .order_by(ReportModel.report_date.desc())
        .limit(limit)
        .all()
    )
    return [_to_summary(r) for r in rows]


@router.get("/timeline")
def get_timeline(
    limit: int = Query(24, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[Dict[str, Any]]:
    rows = (
        db.query(ReportModel)
        .filter(ReportModel.user_id == current_user.id)
        .order_by(ReportModel.report_date.asc())
        .limit(limit)
        .all()
    )
    return [
        {
            "date": r.report_date.strftime("%d %b '%y"),
            "net_worth": r.net_worth,
            "total_asset_value": r.total_asset_value,
            "cash_balance": r.cash_balance,
            "month_income": r.month_income,
            "month_expense": r.month_expense,
        }
        for r in rows
    ]


@router.get("/comparison")
def get_comparison(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    rows = (
        db.query(ReportModel)
        .filter(ReportModel.user_id == current_user.id)
        .order_by(ReportModel.report_date.desc())
        .limit(2)
        .all()
    )
    if not rows:
        return {"current": None, "previous": None,
                "net_worth_delta": 0, "net_worth_delta_pct": 0,
                "income_delta": 0, "expense_delta": 0, "savings_rate_delta": 0}

    current = _to_summary(rows[0])
    previous = _to_summary(rows[1]) if len(rows) > 1 else None

    nw_delta = nw_delta_pct = income_delta = expense_delta = sr_delta = 0.0
    if previous:
        nw_delta = current["net_worth"] - previous["net_worth"]
        nw_delta_pct = (nw_delta / previous["net_worth"] * 100) if previous["net_worth"] else 0.0
        income_delta = current["month_income"] - previous["month_income"]
        expense_delta = current["month_expense"] - previous["month_expense"]
        sr_delta = current["savings_rate"] - previous["savings_rate"]

    return {
        "current": current,
        "previous": previous,
        "net_worth_delta": round(nw_delta, 2),
        "net_worth_delta_pct": round(nw_delta_pct, 2),
        "income_delta": round(income_delta, 2),
        "expense_delta": round(expense_delta, 2),
        "savings_rate_delta": round(sr_delta, 2),
    }


# ── Single report ─────────────────────────────────────────────────────────────

@router.get("/latest")
def get_latest(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    row = (
        db.query(ReportModel)
        .filter(ReportModel.user_id == current_user.id)
        .order_by(ReportModel.report_date.desc())
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="No reports yet")
    return _to_detail(row)


@router.get("/{report_id}")
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    row = db.query(ReportModel).filter(
        ReportModel.id == report_id, ReportModel.user_id == current_user.id
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")
    return _to_detail(row)


@router.delete("/{report_id}", status_code=204)
def delete_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(ReportModel).filter(
        ReportModel.id == report_id, ReportModel.user_id == current_user.id
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")
    db.delete(row)
    db.commit()
