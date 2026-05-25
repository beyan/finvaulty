"""
month_utils.py — Calendar-month helpers with the salary late-credit shift.

Indian payroll quirk: salary for month M is typically credited on the last
working day of month M-1 (e.g. January salary arrives on December 31st).
Counting it in December would inflate that month's income and deflate January's.

The INCOME_SHIFT_DAYS rule: any income transaction in the last N days of a
calendar month is silently attributed to the *next* month for all period
aggregations (cashflow chart, savings rate, snapshot income).

Expenses are never shifted — only income.

Key functions
─────────────
income_in_month(db, model, month_start, month_end)
    Returns the float sum of income "belonging" to [month_start, month_end).

expense_in_month(db, model, month_start, month_end)
    Returns the float sum of expenses in [month_start, month_end) — unchanged,
    no shift applied.

month_boundaries(year, month) → (datetime, datetime)
    Returns (first_of_month, first_of_next_month) as naive UTC datetimes.
"""

from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy import func, and_, or_
from sqlalchemy.orm import Session

# ── Config ────────────────────────────────────────────────────────────────────

INCOME_SHIFT_DAYS: int = 5
"""
Income transactions in the last INCOME_SHIFT_DAYS days of a month are
attributed to the *following* month.  Default: 5 days covers all possible
last-working-day scenarios (31st, 30th, 29th, 28th, or holidays pushing
to 27th).
"""


# ── Boundary helper ───────────────────────────────────────────────────────────

def month_boundaries(year: int, month: int):
    """Return (month_start, month_end) as naive datetimes (UTC midnight).

    month_end is the first instant of the *next* calendar month, so queries
    can use ``timestamp >= month_start AND timestamp < month_end``.
    """
    month_start = datetime(year, month, 1)
    if month == 12:
        month_end = datetime(year + 1, 1, 1)
    else:
        month_end = datetime(year, month + 1, 1)
    return month_start, month_end


# ── Core helpers ──────────────────────────────────────────────────────────────

def income_in_month(db: Session, model, month_start: datetime, month_end: datetime, user_id: Optional[int] = None) -> float:
    """
    Sum of income transactions that *belong* to [month_start, month_end),
    applying the salary late-credit shift:

        Included:
          • Income with timestamp ∈ [month_start, month_end - SHIFT_DAYS)
            — regular income for this month (not in the late-credit window)
          • Income with timestamp ∈ [month_start - SHIFT_DAYS, month_start)
            — salary credited in the last few days of the previous month
            but logically belonging to this month

        Excluded:
          • Income with timestamp ∈ [month_end - SHIFT_DAYS, month_end)
            — credited in the last few days of this month; belongs to
            the *next* month (will be picked up in next month's bucket)

    Example (5-day shift, January):
        month_start = Jan 1   month_end = Feb 1
        Included: Dec 27–31 income  +  Jan 1–26 income
        Excluded: Jan 27–31 income  (counts in February)
    """
    # Cutoff: income on/after this date belongs to the next month
    late_cutoff = month_end - timedelta(days=INCOME_SHIFT_DAYS)
    # Shifted-in: income from the last few days of the previous month
    prev_late_start = month_start - timedelta(days=INCOME_SHIFT_DAYS)

    filters = [
        model.type == "income",
        or_(
            and_(model.timestamp >= month_start, model.timestamp < late_cutoff),
            and_(model.timestamp >= prev_late_start, model.timestamp < month_start),
        ),
    ]
    if user_id is not None:
        filters.append(model.user_id == user_id)

    total = db.query(func.coalesce(func.sum(model.amount), 0.0)).filter(*filters).scalar()
    return float(total)


def expense_in_month(db: Session, model, month_start: datetime, month_end: datetime, user_id: Optional[int] = None) -> float:
    """
    Sum of expense transactions in [month_start, month_end).
    No shift applied — expenses use their actual credit date.
    """
    filters = [
        model.type == "expense",
        model.timestamp >= month_start,
        model.timestamp < month_end,
    ]
    if user_id is not None:
        filters.append(model.user_id == user_id)

    total = db.query(func.coalesce(func.sum(model.amount), 0.0)).filter(*filters).scalar()
    return float(total)


def savings_rate(income: float, expense: float) -> float:
    """Return savings rate as a percentage. 0.0 if income is zero."""
    if income <= 0:
        return 0.0
    return (income - expense) / income * 100
