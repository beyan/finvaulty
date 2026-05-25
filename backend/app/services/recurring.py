"""
recurring.py — SIP / recurring-contribution value calculator.

Supports EPF, PPF, NPS, SSY, Recurring Deposits, Fixed Deposits, and any
other asset class where the user makes periodic contributions at a known rate.

Calculation model
-----------------
We treat all recurring assets as a standard SIP (Systematic Investment Plan)
using the annuity-due future-value formula with *monthly* compounding:

    FV = C_m × [((1 + r_m)^n - 1) / r_m] × (1 + r_m)

where
    C_m  = monthly equivalent of the per-period contribution
    r_m  = monthly interest rate  = annual_rate_pct / 100 / 12
    n    = number of months elapsed since contribution_start_date

Contributions at any frequency (weekly / monthly / quarterly / yearly) are
first normalised to a monthly equivalent before applying the formula.
"""

from datetime import date, datetime
from typing import Optional

from sqlalchemy.orm import Session

# ── Constants ──────────────────────────────────────────────────────────────────

#: Asset classes that support recurring-contribution tracking.
RECURRING_CLASSES = {
    "epf", "ppf", "nps", "ssy",
    "recurring_deposit", "fixed_deposit",
    "savings_scheme", "provident_fund",
    "bonds", "insurance",
}

#: Suggested annual interest rates (%) for each recurring class.
DEFAULT_RATES: dict[str, float] = {
    "epf": 8.25,
    "ppf": 7.1,
    "nps": 10.0,   # equity-heavy; user can adjust
    "ssy": 8.2,
    "recurring_deposit": 7.0,
    "fixed_deposit": 7.5,
    "savings_scheme": 7.5,
    "provident_fund": 8.25,
    "bonds": 7.0,
    "insurance": 6.0,
}

#: How many times per year each frequency contributes.
_PERIODS_PER_YEAR: dict[str, float] = {
    "weekly": 52,
    "monthly": 12,
    "quarterly": 4,
    "yearly": 1,
}


# ── Helpers ────────────────────────────────────────────────────────────────────

def months_between(start: date, end: date) -> int:
    """Whole months from *start* up to (but not including) *end*."""
    return max(0, (end.year - start.year) * 12 + (end.month - start.month))


def calculate_recurring_value(
    contribution_amount: float,
    frequency: str,
    annual_rate_pct: float,
    start_date: date,
    as_of_date: Optional[date] = None,
    initial_balance: float = 0.0,
) -> float:
    """
    Return the estimated future value of a recurring-contribution asset.

    Total FV = lump-sum growth of initial_balance
             + SIP FV of all contributions since start_date

    Parameters
    ----------
    contribution_amount : per-period deposit (in the chosen frequency)
    frequency           : 'weekly' | 'monthly' | 'quarterly' | 'yearly'
    annual_rate_pct     : annual interest rate, e.g. 7.1 for PPF
    start_date          : date the first contribution was made
    as_of_date          : valuation date (defaults to today)
    initial_balance     : pre-existing balance at start_date (e.g. existing EPF corpus)
    """
    if as_of_date is None:
        as_of_date = date.today()

    n = months_between(start_date, as_of_date)
    if n <= 0:
        return round(float(initial_balance or 0), 2)

    r_monthly = annual_rate_pct / 100 / 12

    # ── Part 1: compound the opening balance as a lump sum ────────────────────
    if r_monthly == 0:
        lump_sum_fv = float(initial_balance or 0)
    else:
        lump_sum_fv = float(initial_balance or 0) * (1 + r_monthly) ** n

    # ── Part 2: SIP FV for new contributions ─────────────────────────────────
    periods_yr = _PERIODS_PER_YEAR.get(frequency, 12)
    monthly_contrib = contribution_amount * periods_yr / 12

    if r_monthly == 0:
        sip_fv = monthly_contrib * n
    else:
        # Annuity-due: contributions at the *start* of each period
        sip_fv = monthly_contrib * (((1 + r_monthly) ** n - 1) / r_monthly) * (1 + r_monthly)

    return round(lump_sum_fv + sip_fv, 2)


# ── Bulk update ────────────────────────────────────────────────────────────────

def recalculate_all(db: Session, user_id: Optional[int] = None) -> dict:
    """
    Recalculate current_value (stored as manual_value) for every active
    recurring asset that has all required fields populated.
    When user_id is provided only that user's assets are recalculated.

    Returns a summary dict: { "updated": int, "skipped": int, "errors": int }
    """
    # Import here to avoid circular import at module load time
    from app.models.asset import Asset as AssetModel  # noqa: PLC0415

    q = db.query(AssetModel).filter(
        AssetModel.is_active == True,
        AssetModel.asset_class.in_(list(RECURRING_CLASSES)),
        AssetModel.contribution_amount.isnot(None),
        AssetModel.contribution_frequency.isnot(None),
        AssetModel.interest_rate_pct.isnot(None),
    )
    if user_id is not None:
        q = q.filter(AssetModel.user_id == user_id)
    assets = q.all()

    updated = skipped = errors = 0
    today = date.today()

    for asset in assets:
        try:
            start = asset.contribution_start_date or asset.buy_date or asset.created_at.date()
            fv = calculate_recurring_value(
                contribution_amount=float(asset.contribution_amount),
                frequency=asset.contribution_frequency,
                annual_rate_pct=float(asset.interest_rate_pct),
                start_date=start,
                as_of_date=today,
                initial_balance=float(asset.initial_balance or 0),
            )
            asset.manual_value = fv
            asset.last_calculated_at = datetime.utcnow()
            updated += 1
        except Exception:
            errors += 1

    if updated:
        db.commit()

    skipped = len(assets) - updated - errors
    return {"updated": updated, "skipped": skipped, "errors": errors}
