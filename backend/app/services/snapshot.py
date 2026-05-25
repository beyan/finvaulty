"""
snapshot.py — builds and persists a FinancialReport snapshot.

Extracted as a service so it can be called from:
  - POST /reports/generate  (manual trigger)
  - Dashboard auto-snapshot (once per day on first load)
  - Scheduled tasks (weekly cron)
"""

import json
from datetime import datetime, date
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.asset import Asset as AssetModel, ASSET_CLASS_LABELS
from app.models.category import Category as CategoryModel
from app.models.goal import Goal as GoalModel
from app.models.report import FinancialReport
from app.models.transaction import Transaction as TransactionModel
from app.services.month_utils import income_in_month, expense_in_month, month_boundaries, savings_rate as calc_savings_rate


def build_snapshot(db: Session, note: Optional[str] = None, user_id: Optional[int] = None) -> FinancialReport:
    """
    Compute current financial state and persist it as a FinancialReport row.
    Returns the newly saved ORM object.

    `user_id` is required for multi-user operation; passing None is kept for
    backwards-compatible call sites only and will raise ValueError.
    """
    if user_id is None:
        raise ValueError("build_snapshot requires a user_id")

    today = date.today()

    # ── Transactions (all-time cash balance) ─────────────────────────────────
    income_total = float(
        db.query(func.coalesce(func.sum(TransactionModel.amount), 0.0))
        .filter(TransactionModel.type == "income", TransactionModel.user_id == user_id)
        .scalar()
    )
    expense_total = float(
        db.query(func.coalesce(func.sum(TransactionModel.amount), 0.0))
        .filter(TransactionModel.type == "expense", TransactionModel.user_id == user_id)
        .scalar()
    )
    cash_balance = income_total - expense_total

    # ── Assets ───────────────────────────────────────────────────────────────
    assets = (
        db.query(AssetModel)
        .filter(AssetModel.is_active == True, AssetModel.user_id == user_id)
        .all()
    )
    total_asset_value = sum(a.current_value for a in assets)
    total_invested = sum(a.invested_value for a in assets)
    total_pnl = total_asset_value - total_invested
    total_pnl_pct = (total_pnl / total_invested * 100) if total_invested > 0 else 0.0
    net_worth = total_asset_value + cash_balance

    # ── Allocation ────────────────────────────────────────────────────────────
    alloc: dict = {}
    for a in assets:
        alloc[a.asset_class] = alloc.get(a.asset_class, 0.0) + a.current_value
    allocation = sorted(
        [{"asset_class": k, "label": ASSET_CLASS_LABELS.get(k, k), "value": round(v, 2)}
         for k, v in alloc.items() if v > 0],
        key=lambda x: -x["value"],
    )

    # ── Top 5 assets ─────────────────────────────────────────────────────────
    top_assets = [
        {"id": a.id, "name": a.name, "asset_class": a.asset_class,
         "label": ASSET_CLASS_LABELS.get(a.asset_class, a.asset_class),
         "current_value": round(a.current_value, 2), "pnl_pct": round(a.pnl_pct, 2)}
        for a in sorted(assets, key=lambda x: x.current_value, reverse=True)[:5]
    ]

    # ── Monthly cash flow — with late-salary shift ───────────────────────────
    month_start, month_end = month_boundaries(today.year, today.month)
    month_income = income_in_month(db, TransactionModel, month_start, month_end, user_id=user_id)
    month_expense = expense_in_month(db, TransactionModel, month_start, month_end, user_id=user_id)
    savings_rate = calc_savings_rate(month_income, month_expense)

    # ── Expenses by category ─────────────────────────────────────────────────
    expense_rows = (
        db.query(CategoryModel.name,
                 func.coalesce(func.sum(TransactionModel.amount), 0.0))
        .join(CategoryModel, CategoryModel.id == TransactionModel.category_id)
        .filter(TransactionModel.type == "expense", TransactionModel.user_id == user_id)
        .group_by(CategoryModel.id)
        .all()
    )
    expenses_by_category = sorted(
        [{"name": n, "value": round(float(v), 2)} for n, v in expense_rows],
        key=lambda x: -x["value"],
    )

    # ── Goals ─────────────────────────────────────────────────────────────────
    goals_data = []
    for g in db.query(GoalModel).filter(GoalModel.user_id == user_id).all():
        adj = g.inflation_adjusted_target()
        saved = sum(
            lnk.asset.current_value * ((lnk.allocation_pct or 100.0) / 100.0)
            for lnk in g.linked_assets if lnk.asset
        )
        goals_data.append({
            "id": g.id, "name": g.name, "icon": g.icon, "color": g.color,
            "inflation_adjusted_target": round(adj, 2),
            "current_saved": round(saved, 2),
            "progress_pct": round(min(saved / adj * 100, 100) if adj > 0 else 0, 2),
        })

    # ── Persist ───────────────────────────────────────────────────────────────
    report = FinancialReport(
        user_id=user_id,
        report_date=today,
        generated_at=datetime.utcnow(),
        net_worth=round(net_worth, 2),
        total_asset_value=round(total_asset_value, 2),
        cash_balance=round(cash_balance, 2),
        total_invested=round(total_invested, 2),
        total_pnl=round(total_pnl, 2),
        total_pnl_pct=round(total_pnl_pct, 2),
        month_income=round(month_income, 2),
        month_expense=round(month_expense, 2),
        savings_rate=round(savings_rate, 2),
        allocation_json=json.dumps(allocation),
        top_assets_json=json.dumps(top_assets),
        goals_json=json.dumps(goals_data),
        expenses_by_category_json=json.dumps(expenses_by_category),
        note=note,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report
