import logging

from datetime import datetime, timedelta, date
import calendar
from typing import List, Optional, Dict, Any, Tuple

from fastapi import APIRouter, Depends, status, Query, HTTPException
from fastapi.encoders import jsonable_encoder
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.category import Category as CategoryModel
from app.models.transaction import Transaction as TransactionModel
from app.models.user import User
from app.schemas.transaction import Transaction, TransactionCreate
from app.services.month_utils import income_in_month, expense_in_month, month_boundaries

# Configure the logger
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter()

def get_period_dates(period: str, today: date) -> Tuple[Optional[datetime], Optional[datetime], Optional[datetime], Optional[datetime]]:
    # Returns (start_date, end_date, prev_start_date, prev_end_date)
    # end_date is exclusive, i.e., query should use < end_date
    if period == "thisWeek":
        # Sunday to Saturday
        idx = (today.weekday() + 1) % 7 # Sunday is 0
        start = today - timedelta(days=idx)
        start_dt = datetime.combine(start, datetime.min.time())
        end_dt = start_dt + timedelta(days=7)
        prev_start = start_dt - timedelta(days=7)
        return start_dt, end_dt, prev_start, start_dt
    elif period == "thisMonth":
        start_dt = datetime(today.year, today.month, 1)
        next_month = start_dt.month % 12 + 1
        year_offset = 1 if start_dt.month == 12 else 0
        end_dt = datetime(start_dt.year + year_offset, next_month, 1)
        prev_month = 12 if start_dt.month == 1 else start_dt.month - 1
        prev_year_offset = -1 if start_dt.month == 1 else 0
        prev_start = datetime(start_dt.year + prev_year_offset, prev_month, 1)
        return start_dt, end_dt, prev_start, start_dt
    elif period == "lastMonth":
        current_start_dt = datetime(today.year, today.month, 1)
        prev_month = 12 if current_start_dt.month == 1 else current_start_dt.month - 1
        prev_year_offset = -1 if current_start_dt.month == 1 else 0
        start_dt = datetime(current_start_dt.year + prev_year_offset, prev_month, 1)
        end_dt = current_start_dt
        
        prev_prev_month = 12 if start_dt.month == 1 else start_dt.month - 1
        prev_prev_year_offset = -1 if start_dt.month == 1 else 0
        prev_start = datetime(start_dt.year + prev_prev_year_offset, prev_prev_month, 1)
        return start_dt, end_dt, prev_start, start_dt
    elif period == "last3Months":
        end_dt = datetime.combine(today + timedelta(days=1), datetime.min.time())
        
        # Calculate start_dt (3 months ago)
        start_month = today.month - 3
        start_year = today.year
        if start_month <= 0:
            start_month += 12
            start_year -= 1
        start_dt = datetime(start_year, start_month, today.day)
        
        # Calculate prev_start (6 months ago)
        prev_month = start_month - 3
        prev_year = start_year
        if prev_month <= 0:
            prev_month += 12
            prev_year -= 1
        prev_start = datetime(prev_year, prev_month, today.day)
        
        return start_dt, end_dt, prev_start, start_dt
    return None, None, None, None

@router.get("/")
def list_transactions(
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
  transaction_type: Optional[str] = Query(None, alias="type"),
  period: Optional[str] = Query(None),
  page: int = Query(1, ge=1),
  page_size: int = Query(25, ge=1, le=200),
  ) -> Dict[str, Any]:
  query = db.query(TransactionModel).filter(TransactionModel.user_id == current_user.id)

  if transaction_type:
      query = query.filter(TransactionModel.type == transaction_type)

  if period:
      start_date, end_date, _, _ = get_period_dates(period, date.today())
      if start_date and end_date:
          query = query.filter(TransactionModel.timestamp >= start_date, TransactionModel.timestamp < end_date)

  query = query.options(joinedload(TransactionModel.category))
  query = query.order_by(TransactionModel.timestamp.desc(), TransactionModel.id.desc())

  total = query.count()
  total_pages = max(1, (total + page_size - 1) // page_size)
  items = query.offset((page - 1) * page_size).limit(page_size).all()

  serialized = [
      {
          "id": tx.id,
          "timestamp": tx.timestamp.isoformat() if tx.timestamp else None,
          "type": tx.type,
          "amount": tx.amount,
          "description": tx.description,
          "category_id": tx.category_id,
          "category": {"id": tx.category.id, "name": tx.category.name} if tx.category else None,
      }
      for tx in items
  ]

  return {
      "items": serialized,
      "total": total,
      "page": page,
      "page_size": page_size,
      "total_pages": total_pages,
  }


@router.post("/", response_model=Dict[str, str], status_code=status.HTTP_201_CREATED)
def create_transactions(
  payloads: List[TransactionCreate],
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
):
  transactions = []
  for payload in payloads:
    tx = TransactionModel(
      user_id=current_user.id,
      timestamp=payload.timestamp or datetime.utcnow(),
      type=payload.type,
      amount=payload.amount,
      description=payload.description,
      category_id=payload.category_id,
    )
    transactions.append(tx)
  
  db.add_all(transactions)
  db.commit()
  
  return {"message": f"Successfully created {len(transactions)} transactions"}


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    transaction = (
        db.query(TransactionModel)
        .filter(TransactionModel.id == transaction_id, TransactionModel.user_id == current_user.id)
        .first()
    )
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
        
    db.delete(transaction)
    db.commit()
    return {"ok": True}


@router.get("/spend-anomalies")
def spend_anomalies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    threshold_pct: float = Query(50.0),   # flag if current > avg × (1 + threshold/100)
    min_abs: float = Query(500.0),        # ignore categories with < ₹500 current spend
) -> List[Dict[str, Any]]:
    """
    Compare current-month expense-category spend to the 3-month rolling average.
    Returns only categories where current spend is noticeably higher than usual.

    Each row:
        category_id, name, current, avg_3m, delta_pct, severity, months_sampled
    severity: "warning" (50–99 % above avg)  |  "critical" (≥100 % above avg)
    """
    today = date.today()

    # ── Current-month window ────────────────────────────────────────────────────
    curr_start = datetime(today.year, today.month, 1)
    if today.month == 12:
        curr_end = datetime(today.year + 1, 1, 1)
    else:
        curr_end = datetime(today.year, today.month + 1, 1)

    # ── Helper: boundaries of a month N months before `base` (must be a 1st) ──
    def _month_window(base: datetime, offset: int) -> Tuple[datetime, datetime]:
        m, y = base.month - offset, base.year
        while m <= 0:
            m += 12
            y -= 1
        start = datetime(y, m, 1)
        end   = datetime(y + 1, 1, 1) if m == 12 else datetime(y, m + 1, 1)
        return start, end

    # ── Per-category spend in a window ─────────────────────────────────────────
    def _cat_spend(start: datetime, end: datetime) -> dict:
        rows = (
            db.query(
                CategoryModel.id,
                CategoryModel.name,
                func.sum(TransactionModel.amount).label("total"),
            )
            .join(TransactionModel, TransactionModel.category_id == CategoryModel.id)
            .filter(
                TransactionModel.user_id == current_user.id,
                TransactionModel.type == "expense",
                TransactionModel.timestamp >= start,
                TransactionModel.timestamp < end,
            )
            .group_by(CategoryModel.id)
            .all()
        )
        return {row.id: (row.name, float(row.total)) for row in rows}

    curr = _cat_spend(curr_start, curr_end)

    # Collect spend for the 3 complete months preceding the current month
    prior_months = [_cat_spend(*_month_window(curr_start, i)) for i in range(1, 4)]

    result = []
    for cat_id, (cat_name, curr_amt) in curr.items():
        if curr_amt < min_abs:
            continue  # too small to care about

        prior_vals = [m[cat_id][1] for m in prior_months if cat_id in m]
        if len(prior_vals) < 2:
            continue  # need at least 2 prior months of history

        avg = sum(prior_vals) / len(prior_vals)
        if avg <= 0:
            continue

        delta_pct = ((curr_amt - avg) / avg) * 100
        if delta_pct < threshold_pct:
            continue  # within normal range

        result.append({
            "category_id": cat_id,
            "name": cat_name,
            "current": round(curr_amt, 2),
            "avg_3m": round(avg, 2),
            "delta_pct": round(delta_pct, 1),
            "severity": "critical" if delta_pct >= 100 else "warning",
            "months_sampled": len(prior_vals),
        })

    result.sort(key=lambda r: -r["delta_pct"])
    return result


@router.get("/budget-vs-actual")
def budget_vs_actual(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    period: Optional[str] = Query("thisMonth"),
) -> List[Dict[str, Any]]:
    """
    Returns per-category budget vs actual for expense categories.
    Includes:
      - All expense categories that have a monthly_budget set (even if $0 spent)
      - All expense categories with spending in the period (even if no budget set)
    Sorted: over-budget first, then by actual spend descending.
    """
    today = date.today()
    start_date, end_date, _, _ = get_period_dates(period or "thisMonth", today)

    # Actual spend per expense category in the period
    q = (
        db.query(CategoryModel.id, CategoryModel.name, CategoryModel.monthly_budget,
                 func.coalesce(func.sum(TransactionModel.amount), 0.0).label("actual"))
        .outerjoin(TransactionModel, (TransactionModel.category_id == CategoryModel.id)
                   & (TransactionModel.user_id == current_user.id)
                   & (TransactionModel.type == "expense")
                   & (TransactionModel.timestamp >= start_date)
                   & (TransactionModel.timestamp < end_date))
        .filter(CategoryModel.user_id == current_user.id, CategoryModel.type == "expense")
        .group_by(CategoryModel.id)
    )

    rows = q.all()

    # Keep only rows that have a budget OR have spending
    result = []
    for cat_id, name, budget, actual in rows:
        actual_f = float(actual)
        if budget is None and actual_f == 0:
            continue
        pct = round((actual_f / budget * 100), 1) if budget and budget > 0 else None
        result.append({
            "category_id": cat_id,
            "name": name,
            "budget": budget,
            "actual": actual_f,
            "pct": pct,
            "over_budget": (actual_f > budget) if budget is not None else False,
        })

    # Sort: over-budget first, then by actual desc
    result.sort(key=lambda r: (not r["over_budget"], -r["actual"]))
    return result


@router.get("/summary")
def transactions_summary(
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
  period: Optional[str] = Query(None)
  ) -> Dict[str, Any]:
  uid = current_user.id

  def get_query(tx_type: str):
      return (
          db.query(func.coalesce(func.sum(TransactionModel.amount), 0.0))
          .filter(TransactionModel.user_id == uid, TransactionModel.type == tx_type)
      )

  income_query = get_query("income")
  expense_query = get_query("expense")

  prev_income_query = get_query("income")
  prev_expense_query = get_query("expense")

  def get_avg_query(tx_type: str):
      return (
          db.query(func.coalesce(func.avg(TransactionModel.amount), 0.0))
          .filter(TransactionModel.user_id == uid, TransactionModel.type == tx_type)
      )

  income_avg_query = get_avg_query("income")
  expense_avg_query = get_avg_query("expense")

  def get_cat_query(tx_type: str):
      return (
          db.query(CategoryModel.name, func.coalesce(func.sum(TransactionModel.amount), 0.0))
          .join(CategoryModel, CategoryModel.id == TransactionModel.category_id)
          .filter(TransactionModel.user_id == uid, TransactionModel.type == tx_type)
          .group_by(CategoryModel.id)
      )

  expense_cat_query = get_cat_query("expense")
  income_cat_query = get_cat_query("income")

  percentage_change_income = 0.0
  percentage_change_expense = 0.0

  # Month-based periods apply the late-salary shift to income.
  # Week/rolling periods use raw timestamp filtering (no shift needed).
  MONTH_PERIODS = {"thisMonth", "lastMonth"}

  if period:
      start_date, end_date, prev_start_date, prev_end_date = get_period_dates(period, date.today())

      if start_date and end_date and prev_start_date and prev_end_date:
          if period in MONTH_PERIODS:
              # Income uses shift-aware helper; expenses use raw filter
              income_total = income_in_month(db, TransactionModel, start_date, end_date, user_id=uid)
              expense_total = expense_in_month(db, TransactionModel, start_date, end_date, user_id=uid)
              prev_income_total = income_in_month(db, TransactionModel, prev_start_date, prev_end_date, user_id=uid)
              prev_expense_total = expense_in_month(db, TransactionModel, prev_start_date, prev_end_date, user_id=uid)
          else:
              income_query = income_query.filter(TransactionModel.timestamp >= start_date, TransactionModel.timestamp < end_date)
              expense_query = expense_query.filter(TransactionModel.timestamp >= start_date, TransactionModel.timestamp < end_date)
              prev_income_query = prev_income_query.filter(TransactionModel.timestamp >= prev_start_date, TransactionModel.timestamp < prev_end_date)
              prev_expense_query = prev_expense_query.filter(TransactionModel.timestamp >= prev_start_date, TransactionModel.timestamp < prev_end_date)
              income_total = income_query.scalar()
              expense_total = expense_query.scalar()
              prev_income_total = prev_income_query.scalar()
              prev_expense_total = prev_expense_query.scalar()

          income_avg_query = income_avg_query.filter(TransactionModel.timestamp >= start_date, TransactionModel.timestamp < end_date)
          expense_avg_query = expense_avg_query.filter(TransactionModel.timestamp >= start_date, TransactionModel.timestamp < end_date)
          expense_cat_query = expense_cat_query.filter(TransactionModel.timestamp >= start_date, TransactionModel.timestamp < end_date)
          income_cat_query = income_cat_query.filter(TransactionModel.timestamp >= start_date, TransactionModel.timestamp < end_date)

          if prev_income_total > 0:
              percentage_change_income = ((income_total - prev_income_total) / prev_income_total) * 100
          elif income_total > 0:
              percentage_change_income = 100.0

          if prev_expense_total > 0:
              percentage_change_expense = ((expense_total - prev_expense_total) / prev_expense_total) * 100
          elif expense_total > 0:
              percentage_change_expense = 100.0
  else:
      income_total = income_query.scalar()
      expense_total = expense_query.scalar()

  cash_balance = float(income_total) - float(expense_total)

  expense_rows = expense_cat_query.all()
  expenses_by_category = [
    {"name": name, "value": float(total)} for name, total in expense_rows
  ]
  # Sort descending by value to get top categories easily
  expenses_by_category.sort(key=lambda x: x["value"], reverse=True)

  incomes_rows = income_cat_query.all()
  incomes_by_category = [
    {"name": name, "value": float(total)} for name, total in incomes_rows
  ]
  incomes_by_category.sort(key=lambda x: x["value"], reverse=True)

  return {
    "income_total": float(income_total),
    "expense_total": float(expense_total),
    "income_average": float(income_avg_query.scalar()),
    "expense_average": float(expense_avg_query.scalar()),
    "cash_balance": cash_balance,
    "percentage_change_income": round(float(percentage_change_income), 2),
    "percentage_change_expense": round(float(percentage_change_expense), 2),
    "expenses_by_category": expenses_by_category,
    "income_by_category": incomes_by_category
  }

