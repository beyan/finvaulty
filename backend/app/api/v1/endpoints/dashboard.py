from datetime import datetime, date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.asset import Asset as AssetModel, ASSET_CLASS_LABELS
from app.models.category import Category as CategoryModel
from app.models.goal import Goal as GoalModel
from app.models.report import FinancialReport as ReportModel
from app.models.transaction import Transaction as TransactionModel
from app.models.user import User
from app.services.snapshot import build_snapshot
from app.services.month_utils import (
    income_in_month, expense_in_month, month_boundaries,
    savings_rate as calc_savings_rate,
)


def _inr(amount: float) -> str:
    """Format a Rupee amount as a compact human-readable string."""
    n = abs(amount)
    if n >= 10_000_000:
        v = n / 10_000_000
        return f"₹{v:.2f}Cr".rstrip("0").rstrip(".")
    if n >= 100_000:
        v = n / 100_000
        s = f"{v:.2f}".rstrip("0").rstrip(".")
        return f"₹{s}L"
    return f"₹{n:,.0f}"

router = APIRouter()


@router.get("/summary")
def dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    uid = current_user.id

    # ------------------------------------------------------------------
    # 1. Transaction totals for cash balance
    # ------------------------------------------------------------------
    income_total = float(
        db.query(func.coalesce(func.sum(TransactionModel.amount), 0.0))
        .filter(TransactionModel.type == "income", TransactionModel.user_id == uid)
        .scalar()
    )
    expense_total = float(
        db.query(func.coalesce(func.sum(TransactionModel.amount), 0.0))
        .filter(TransactionModel.type == "expense", TransactionModel.user_id == uid)
        .scalar()
    )
    cash_balance = income_total - expense_total

    # ------------------------------------------------------------------
    # 2. Asset totals
    # ------------------------------------------------------------------
    assets = db.query(AssetModel).filter(
        AssetModel.is_active == True,
        AssetModel.user_id == uid,
    ).all()

    total_invested = sum(a.invested_value for a in assets)
    total_asset_value = sum(a.current_value for a in assets)
    total_pnl = total_asset_value - total_invested
    total_pnl_pct = (total_pnl / total_invested * 100) if total_invested > 0 else 0.0

    # Allocation by class
    allocation: Dict[str, float] = {}
    for a in assets:
        allocation[a.asset_class] = allocation.get(a.asset_class, 0.0) + a.current_value

    allocation_list = [
        {
            "asset_class": cls,
            "label": ASSET_CLASS_LABELS.get(cls, cls),
            "value": round(val, 2),
        }
        for cls, val in sorted(allocation.items(), key=lambda x: -x[1])
        if val > 0
    ]

    # Top 5 assets by value
    top_assets = sorted(assets, key=lambda a: a.current_value, reverse=True)[:5]
    top_assets_list = [
        {
            "id": a.id,
            "name": a.name,
            "asset_class": a.asset_class,
            "label": ASSET_CLASS_LABELS.get(a.asset_class, a.asset_class),
            "current_value": round(a.current_value, 2),
            "pnl_pct": round(a.pnl_pct, 2),
        }
        for a in top_assets
    ]

    # Net worth = asset portfolio + liquid cash balance
    net_worth = total_asset_value + cash_balance

    # ------------------------------------------------------------------
    # 3. Monthly cash-flow for the last 6 months
    # ------------------------------------------------------------------
    monthly_cashflow = _monthly_cashflow(db, uid=uid, months=6)

    # ------------------------------------------------------------------
    # 4. Expenses by category (all-time)
    # ------------------------------------------------------------------
    expense_rows = (
        db.query(CategoryModel.name, func.coalesce(func.sum(TransactionModel.amount), 0.0))
        .join(CategoryModel, CategoryModel.id == TransactionModel.category_id)
        .filter(TransactionModel.type == "expense", TransactionModel.user_id == uid)
        .group_by(CategoryModel.id)
        .all()
    )
    expenses_by_category = sorted(
        [{"name": n, "value": float(v)} for n, v in expense_rows],
        key=lambda x: -x["value"],
    )

    # ------------------------------------------------------------------
    # 5. Goals summary
    # ------------------------------------------------------------------
    goals = db.query(GoalModel).filter(GoalModel.user_id == uid).all()
    goals_summary = []
    for g in goals:
        adj = g.inflation_adjusted_target()
        saved = sum(
            link.asset.current_value * ((link.allocation_pct or 100.0) / 100.0)
            for link in g.linked_assets if link.asset
        )
        goals_summary.append({
            "id": g.id,
            "name": g.name,
            "icon": g.icon,
            "color": g.color,
            "inflation_adjusted_target": round(adj, 2),
            "current_saved": round(saved, 2),
            "progress_pct": round(min(saved / adj * 100, 100) if adj > 0 else 0, 2),
        })

    # ------------------------------------------------------------------
    # 6. Savings rate (this month) — with late-salary shift
    # ------------------------------------------------------------------
    today = datetime.utcnow().date()
    month_start, month_end = month_boundaries(today.year, today.month)
    month_income = income_in_month(db, TransactionModel, month_start, month_end, user_id=uid)
    month_expense = expense_in_month(db, TransactionModel, month_start, month_end, user_id=uid)
    savings_rate = calc_savings_rate(month_income, month_expense)

    # ------------------------------------------------------------------
    # 7. Auto-snapshot: silently save one snapshot per day on first load
    # ------------------------------------------------------------------
    _auto_snapshot(db, uid=uid)

    # ------------------------------------------------------------------
    # 8. Net worth timeline from saved reports (last 24 snapshots)
    # ------------------------------------------------------------------
    timeline = _net_worth_timeline(db, uid=uid, limit=24)

    # MoM comparison from last two snapshots
    nw_change_pct = 0.0
    snapshots = (
        db.query(ReportModel)
        .filter(ReportModel.user_id == uid)
        .order_by(ReportModel.report_date.desc())
        .limit(2)
        .all()
    )
    if len(snapshots) == 2:
        prev_nw = snapshots[1].net_worth
        if prev_nw:
            nw_change_pct = round((snapshots[0].net_worth - prev_nw) / prev_nw * 100, 2)

    return {
        "net_worth": round(net_worth, 2),
        "net_worth_change_pct": nw_change_pct,
        "cash_balance": round(cash_balance, 2),
        "total_asset_value": round(total_asset_value, 2),
        "total_invested": round(total_invested, 2),
        "total_pnl": round(total_pnl, 2),
        "total_pnl_pct": round(total_pnl_pct, 2),
        "allocation": allocation_list,
        "top_assets": top_assets_list,
        "expenses_by_category": expenses_by_category,
        "monthly_cashflow": monthly_cashflow,
        "month_income": round(month_income, 2),
        "month_expense": round(month_expense, 2),
        "savings_rate": round(savings_rate, 2),
        "goals_summary": goals_summary,
        "net_worth_timeline": timeline,
    }


def _auto_snapshot(db: Session, uid: Optional[int] = None) -> None:
    """Create one snapshot per calendar day, silently (no-op if already exists)."""
    today = date.today()
    q = db.query(ReportModel).filter(ReportModel.report_date == today)
    if uid is not None:
        q = q.filter(ReportModel.user_id == uid)
    exists = q.first()
    if not exists:
        try:
            build_snapshot(db, user_id=uid)
        except Exception:
            pass  # Never break the dashboard for a snapshot failure


def _net_worth_timeline(db: Session, uid: Optional[int] = None, limit: int = 24) -> List[Dict]:
    q = db.query(ReportModel)
    if uid is not None:
        q = q.filter(ReportModel.user_id == uid)
    rows = q.order_by(ReportModel.report_date.asc()).limit(limit).all()
    return [
        {
            "date": r.report_date.strftime("%d %b '%y"),
            "net_worth": r.net_worth,
            "total_asset_value": r.total_asset_value,
            "cash_balance": r.cash_balance,
        }
        for r in rows
    ]


@router.get("/year-in-review")
def year_in_review(
    year: int = 2025,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """
    Full-year summary for the Year-in-Review page.

    Returns:
        net_worth      — current value + start-of-year snapshot delta
        portfolio      — value, gains, invested this year, asset count
        best_asset     — top performer by pnl_pct  (None if no priceable assets)
        spending       — income / expense totals, top categories, biggest month
        goals          — all goals with progress
    """
    uid = current_user.id
    year_start = datetime(year, 1, 1)
    year_end   = datetime(year + 1, 1, 1)

    # ── 1. Portfolio snapshot ────────────────────────────────────────────────
    assets = db.query(AssetModel).filter(
        AssetModel.is_active == True,
        AssetModel.user_id == uid,
    ).all()

    total_value    = sum(a.current_value  for a in assets)
    total_invested = sum(a.invested_value for a in assets)
    total_gains    = total_value - total_invested
    gain_pct       = (total_gains / total_invested * 100) if total_invested > 0 else 0.0

    # Assets added during the year (use created_at since buy_date may be empty)
    invested_this_year = sum(
        a.invested_value for a in assets
        if a.created_at and year_start <= a.created_at < year_end
    )

    # ── 2. Best asset ────────────────────────────────────────────────────────
    tradeable  = [a for a in assets if a.invested_value > 0 and a.pnl_pct != 0]
    best_asset = None
    if tradeable:
        champion = max(tradeable, key=lambda a: a.pnl_pct)
        if champion.pnl_pct != 0:
            best_asset = {
                "name":       champion.name,
                "asset_class": champion.asset_class,
                "pnl":        round(champion.pnl, 2),
                "pnl_pct":    round(champion.pnl_pct, 2),
            }

    # ── 3. Net worth — current vs start-of-year snapshot ─────────────────────
    all_income  = float(db.query(func.coalesce(func.sum(TransactionModel.amount), 0)).filter(
        TransactionModel.type == "income", TransactionModel.user_id == uid,
    ).scalar())
    all_expense = float(db.query(func.coalesce(func.sum(TransactionModel.amount), 0)).filter(
        TransactionModel.type == "expense", TransactionModel.user_id == uid,
    ).scalar())
    current_nw  = total_value + (all_income - all_expense)

    start_nw_row = (
        db.query(ReportModel)
        .filter(ReportModel.report_date < year_start.date(), ReportModel.user_id == uid)
        .order_by(ReportModel.report_date.desc())
        .first()
    )
    start_nw   = float(start_nw_row.net_worth) if start_nw_row else None
    nw_change  = round(current_nw - start_nw, 2) if start_nw is not None else None
    nw_chg_pct = round(nw_change / start_nw * 100, 2) if start_nw else None

    # ── 4. Spending / income for the year ────────────────────────────────────
    yr_income  = float(db.query(func.coalesce(func.sum(TransactionModel.amount), 0)).filter(
        TransactionModel.type == "income",
        TransactionModel.user_id == uid,
        TransactionModel.timestamp >= year_start,
        TransactionModel.timestamp < year_end,
    ).scalar())

    yr_expense = float(db.query(func.coalesce(func.sum(TransactionModel.amount), 0)).filter(
        TransactionModel.type == "expense",
        TransactionModel.user_id == uid,
        TransactionModel.timestamp >= year_start,
        TransactionModel.timestamp < year_end,
    ).scalar())

    savings_rate_yr = ((yr_income - yr_expense) / yr_income * 100) if yr_income > 0 else 0.0

    tx_count = db.query(func.count(TransactionModel.id)).filter(
        TransactionModel.user_id == uid,
        TransactionModel.timestamp >= year_start,
        TransactionModel.timestamp < year_end,
    ).scalar() or 0

    # Top expense categories for the year
    cat_rows = (
        db.query(
            CategoryModel.name,
            func.sum(TransactionModel.amount).label("total"),
        )
        .join(TransactionModel, TransactionModel.category_id == CategoryModel.id)
        .filter(
            TransactionModel.type == "expense",
            TransactionModel.user_id == uid,
            TransactionModel.timestamp >= year_start,
            TransactionModel.timestamp < year_end,
        )
        .group_by(CategoryModel.id)
        .order_by(func.sum(TransactionModel.amount).desc())
        .limit(5)
        .all()
    )
    top_cats = [
        {
            "name":   row.name,
            "amount": round(float(row.total), 2),
            "pct":    round(float(row.total) / yr_expense * 100, 1) if yr_expense > 0 else 0,
        }
        for row in cat_rows
    ]
    cats_used = db.query(func.count(func.distinct(TransactionModel.category_id))).filter(
        TransactionModel.type == "expense",
        TransactionModel.user_id == uid,
        TransactionModel.timestamp >= year_start,
        TransactionModel.timestamp < year_end,
    ).scalar() or 0

    # Biggest spending month
    month_rows = (
        db.query(
            func.strftime("%m", TransactionModel.timestamp).label("mo"),
            func.sum(TransactionModel.amount).label("total"),
        )
        .filter(
            TransactionModel.type == "expense",
            TransactionModel.user_id == uid,
            TransactionModel.timestamp >= year_start,
            TransactionModel.timestamp < year_end,
        )
        .group_by("mo")
        .order_by(func.sum(TransactionModel.amount).desc())
        .first()
    )
    biggest_month = None
    if month_rows and month_rows.mo:
        MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
        biggest_month = {
            "label":  MONTH_NAMES[int(month_rows.mo) - 1],
            "amount": round(float(month_rows.total), 2),
        }

    # Count distinct active months
    active_months_rows = (
        db.query(func.strftime("%m", TransactionModel.timestamp).label("mo"))
        .filter(
            TransactionModel.user_id == uid,
            TransactionModel.timestamp >= year_start,
            TransactionModel.timestamp < year_end,
        )
        .distinct()
        .all()
    )
    active_months = len(active_months_rows)

    # ── 5. Goals ─────────────────────────────────────────────────────────────
    goals_data = []
    for g in db.query(GoalModel).filter(GoalModel.user_id == uid).all():
        adj   = g.inflation_adjusted_target()
        saved = sum(
            lnk.asset.current_value * ((lnk.allocation_pct or 100.0) / 100.0)
            for lnk in g.linked_assets if lnk.asset
        )
        goals_data.append({
            "id":                        g.id,
            "name":                      g.name,
            "icon":                      g.icon or "🎯",
            "color":                     g.color or "#4F46E5",
            "progress_pct":              round(min(saved / adj * 100, 100) if adj > 0 else 0, 1),
            "current_saved":             round(saved, 2),
            "inflation_adjusted_target": round(adj, 2),
        })

    return {
        "year": year,
        "net_worth": {
            "current":    round(current_nw, 2),
            "start_of_year": round(start_nw, 2) if start_nw is not None else None,
            "change":     nw_change,
            "change_pct": nw_chg_pct,
        },
        "portfolio": {
            "total_value":       round(total_value, 2),
            "total_invested":    round(total_invested, 2),
            "total_gains":       round(total_gains, 2),
            "gain_pct":          round(gain_pct, 2),
            "invested_this_year": round(invested_this_year, 2),
            "asset_count":       len(assets),
        },
        "best_asset": best_asset,
        "spending": {
            "total_expense":     round(yr_expense, 2),
            "total_income":      round(yr_income, 2),
            "savings_rate":      round(savings_rate_yr, 1),
            "transaction_count": int(tx_count),
            "categories_used":   int(cats_used),
            "top_categories":    top_cats,
            "biggest_month":     biggest_month,
            "active_months":     active_months,
        },
        "goals": goals_data,
    }


@router.get("/insights")
def daily_insights(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[Dict[str, Any]]:
    """
    Compute up to 6 contextual insight strings from live portfolio and
    transaction data.  Each item: { text, category, icon }.

    Categories (and their default icon hints):
        savings   → savings
        spending  → shopping_cart | compare_arrows
        goal      → flag
        portfolio → trending_up | trending_down
        budget    → check_circle | warning
    """
    uid = current_user.id
    today = datetime.utcnow().date()
    results: List[Dict[str, Any]] = []

    # ── Month windows ────────────────────────────────────────────────────────
    curr_start, curr_end = month_boundaries(today.year, today.month)

    prev_month = today.month - 1
    prev_year  = today.year
    if prev_month <= 0:
        prev_month = 12
        prev_year -= 1
    prev_start, prev_end = month_boundaries(prev_year, prev_month)

    # ── Helpers ──────────────────────────────────────────────────────────────
    def _push(text: str, category: str, icon: str) -> None:
        results.append({"text": text, "category": category, "icon": icon})

    # ── 1. Savings rate (with MoM comparison) ────────────────────────────────
    curr_inc = income_in_month(db, TransactionModel, curr_start, curr_end, user_id=uid)
    curr_exp = expense_in_month(db, TransactionModel, curr_start, curr_end, user_id=uid)
    prev_inc = income_in_month(db, TransactionModel, prev_start, prev_end, user_id=uid)
    prev_exp = expense_in_month(db, TransactionModel, prev_start, prev_end, user_id=uid)

    if curr_inc > 0:
        curr_rate = (curr_inc - curr_exp) / curr_inc * 100
        if prev_inc > 0:
            prev_rate = (prev_inc - prev_exp) / prev_inc * 100
            delta = curr_rate - prev_rate
            if abs(delta) >= 2:
                dir_word = "up" if delta > 0 else "down"
                _push(
                    f"Your savings rate is {curr_rate:.0f}% this month — "
                    f"{dir_word} {abs(delta):.0f} pp vs last month.",
                    "savings", "savings",
                )
            else:
                _push(
                    f"You're saving {curr_rate:.0f}% of your income this month, "
                    f"consistent with last month.",
                    "savings", "savings",
                )
        else:
            _push(
                f"You're saving {curr_rate:.0f}% of your income this month.",
                "savings", "savings",
            )

    # ── 2. Top expense category this month ───────────────────────────────────
    top_cat_row = (
        db.query(
            CategoryModel.name,
            func.sum(TransactionModel.amount).label("total"),
        )
        .join(TransactionModel, TransactionModel.category_id == CategoryModel.id)
        .filter(
            TransactionModel.type == "expense",
            TransactionModel.user_id == uid,
            TransactionModel.timestamp >= curr_start,
            TransactionModel.timestamp < curr_end,
        )
        .group_by(CategoryModel.id)
        .order_by(func.sum(TransactionModel.amount).desc())
        .first()
    )
    if top_cat_row:
        cat_name, cat_total = top_cat_row
        total_exp_safe = curr_exp if curr_exp > 0 else 1
        pct = cat_total / total_exp_safe * 100
        _push(
            f"{cat_name} is your biggest expense this month at {_inr(cat_total)} "
            f"— {pct:.0f}% of total spend.",
            "spending", "shopping_cart",
        )

    # ── 3. Goal closest to completion ────────────────────────────────────────
    goals = db.query(GoalModel).filter(GoalModel.user_id == uid).all()
    best_goal_row: tuple | None = None
    best_pct = -1.0
    for g in goals:
        adj = g.inflation_adjusted_target()
        if adj <= 0:
            continue
        saved = sum(
            lnk.asset.current_value * ((lnk.allocation_pct or 100.0) / 100.0)
            for lnk in g.linked_assets
            if lnk.asset
        )
        prog = min(saved / adj * 100, 100.0)
        if prog > best_pct:
            best_pct = prog
            best_goal_row = (g.name, saved, adj, prog)

    if best_goal_row and best_pct > 0:
        gname, gsaved, gtarget, gprog = best_goal_row
        _push(
            f"You're {gprog:.0f}% of the way to your '{gname}' goal — "
            f"{_inr(gsaved)} of {_inr(gtarget)} funded.",
            "goal", "flag",
        )

    # ── 4. Best (or worst) performing asset ──────────────────────────────────
    assets = db.query(AssetModel).filter(
        AssetModel.is_active == True,
        AssetModel.user_id == uid,
    ).all()
    tradeable = [a for a in assets if a.invested_value > 0 and a.pnl_pct != 0]

    if tradeable:
        best = max(tradeable, key=lambda a: a.pnl_pct)
        if best.pnl_pct >= 5:
            _push(
                f"{best.name} is your top performer at +{best.pnl_pct:.1f}% "
                f"({_inr(best.pnl)} gain).",
                "portfolio", "trending_up",
            )
        else:
            worst = min(tradeable, key=lambda a: a.pnl_pct)
            if worst.pnl_pct <= -5:
                _push(
                    f"{worst.name} is down {abs(worst.pnl_pct):.1f}% "
                    f"— consider reviewing that position.",
                    "portfolio", "trending_down",
                )
            elif tradeable:
                # Fall back: report overall portfolio P&L
                total_inv  = sum(a.invested_value for a in assets)
                total_val  = sum(a.current_value  for a in assets)
                total_pnl  = total_val - total_inv
                total_pnl_pct = (total_pnl / total_inv * 100) if total_inv > 0 else 0
                if total_pnl_pct != 0:
                    sign = "+" if total_pnl_pct >= 0 else ""
                    _push(
                        f"Your portfolio is {sign}{total_pnl_pct:.1f}% overall "
                        f"— a {'gain' if total_pnl >= 0 else 'loss'} of {_inr(total_pnl)}.",
                        "portfolio", "trending_up" if total_pnl >= 0 else "trending_down",
                    )

    # ── 5. Budget adherence this month ───────────────────────────────────────
    budget_rows = (
        db.query(
            CategoryModel.name,
            CategoryModel.monthly_budget,
            func.coalesce(func.sum(TransactionModel.amount), 0.0).label("actual"),
        )
        .outerjoin(
            TransactionModel,
            (TransactionModel.category_id == CategoryModel.id)
            & (TransactionModel.type == "expense")
            & (TransactionModel.user_id == uid)
            & (TransactionModel.timestamp >= curr_start)
            & (TransactionModel.timestamp < curr_end),
        )
        .filter(
            CategoryModel.user_id == uid,
            CategoryModel.type == "expense",
            CategoryModel.monthly_budget.isnot(None),
        )
        .group_by(CategoryModel.id)
        .all()
    )

    if budget_rows:
        over = [
            (n, b, float(a))
            for n, b, a in budget_rows
            if float(a) > b
        ]
        within_count = len(budget_rows) - len(over)
        if not over and within_count > 0:
            _push(
                f"You're within budget across all {within_count} tracked "
                f"categor{'y' if within_count == 1 else 'ies'} this month. Keep it up!",
                "budget", "check_circle",
            )
        elif over:
            worst = max(over, key=lambda x: x[2] - x[1])
            overshoot = worst[2] - worst[1]
            n = len(over)
            _push(
                f"{n} categor{'y' if n == 1 else 'ies'} over budget this month — "
                f"{worst[0]} leads at {_inr(overshoot)} over limit.",
                "budget", "warning",
            )

    # ── 6. Month-over-month spend trend ──────────────────────────────────────
    if curr_exp > 0 and prev_exp > 0:
        delta_spend     = curr_exp - prev_exp
        delta_spend_pct = abs(delta_spend) / prev_exp * 100
        if delta_spend_pct >= 8:          # only surface if change is meaningful
            direction = "more" if delta_spend > 0 else "less"
            _push(
                f"You've spent {_inr(abs(delta_spend))} {direction} this month vs last "
                f"({delta_spend_pct:.0f}% {direction}).",
                "spending", "compare_arrows",
            )

    return results


def _monthly_cashflow(db: Session, uid: Optional[int] = None, months: int = 6) -> List[Dict[str, Any]]:
    """
    Build month-by-month income/expense/savings for the last N months.
    Income uses the late-salary shift (income_in_month); expenses do not.
    """
    today = datetime.utcnow().date()
    result = []
    for i in range(months - 1, -1, -1):
        year = today.year
        month = today.month - i
        while month <= 0:
            month += 12
            year -= 1
        start, end = month_boundaries(year, month)

        inc = income_in_month(db, TransactionModel, start, end, user_id=uid)
        exp = expense_in_month(db, TransactionModel, start, end, user_id=uid)
        result.append({
            "month": start.strftime("%b '%y"),
            "income": round(inc, 2),
            "expense": round(exp, 2),
            "savings": round(inc - exp, 2),
        })
    return result
