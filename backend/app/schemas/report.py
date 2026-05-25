from datetime import datetime, date
from typing import Any, Dict, List, Optional
from pydantic import BaseModel


class ReportSummary(BaseModel):
    """Lightweight row used in the history table and timeline chart."""
    id: int
    report_date: date
    generated_at: datetime
    net_worth: float
    total_asset_value: float
    cash_balance: float
    total_invested: float
    total_pnl: float
    total_pnl_pct: float
    month_income: float
    month_expense: float
    savings_rate: float
    note: Optional[str] = None

    class Config:
        from_attributes = True


class ReportDetail(ReportSummary):
    """Full report including JSON breakdown fields."""
    allocation: List[Dict[str, Any]] = []
    top_assets: List[Dict[str, Any]] = []
    goals: List[Dict[str, Any]] = []
    expenses_by_category: List[Dict[str, Any]] = []

    class Config:
        from_attributes = True


class ReportGenerateRequest(BaseModel):
    note: Optional[str] = None


class PeriodComparison(BaseModel):
    """Two consecutive snapshots compared — used for MoM/WoW delta cards."""
    current: ReportSummary
    previous: Optional[ReportSummary] = None
    net_worth_delta: float = 0.0
    net_worth_delta_pct: float = 0.0
    income_delta: float = 0.0
    expense_delta: float = 0.0
    savings_rate_delta: float = 0.0
