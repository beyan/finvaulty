"""
FinancialReport — periodic snapshots of the user's complete financial picture.

Each row is an immutable point-in-time record. They accumulate over time and
power the net-worth timeline chart, period-over-period comparisons, and the
scheduled-task report emails.
"""

import json
from datetime import datetime, date
from typing import Any, Dict, List

from sqlalchemy import Column, ForeignKey, Integer, Float, Date, DateTime, String, Text
from app.db.base import Base


class FinancialReport(Base):
    __tablename__ = "financial_reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    report_date = Column(Date, nullable=False, index=True)   # calendar date this snapshot represents
    generated_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # ── Net worth ────────────────────────────────────────────────────────────
    net_worth = Column(Float, nullable=False, default=0.0)
    total_asset_value = Column(Float, nullable=False, default=0.0)
    cash_balance = Column(Float, nullable=False, default=0.0)

    # ── Investments ──────────────────────────────────────────────────────────
    total_invested = Column(Float, nullable=False, default=0.0)
    total_pnl = Column(Float, nullable=False, default=0.0)
    total_pnl_pct = Column(Float, nullable=False, default=0.0)

    # ── Cash flow (calendar month of report_date) ────────────────────────────
    month_income = Column(Float, nullable=False, default=0.0)
    month_expense = Column(Float, nullable=False, default=0.0)
    savings_rate = Column(Float, nullable=False, default=0.0)

    # ── Rich detail stored as JSON strings ───────────────────────────────────
    allocation_json = Column(Text, nullable=True)          # [{asset_class, label, value}]
    top_assets_json = Column(Text, nullable=True)          # [{id, name, current_value, pnl_pct}]
    goals_json = Column(Text, nullable=True)               # [{id, name, progress_pct, ...}]
    expenses_by_category_json = Column(Text, nullable=True)  # [{name, value}]

    # ── Optional human note ──────────────────────────────────────────────────
    note = Column(String(500), nullable=True)

    # ── Helpers ──────────────────────────────────────────────────────────────
    def _load(self, field: str) -> List[Dict[str, Any]]:
        raw = getattr(self, field)
        if not raw:
            return []
        try:
            return json.loads(raw)
        except (TypeError, ValueError):
            return []

    @property
    def allocation(self) -> List[Dict[str, Any]]:
        return self._load("allocation_json")

    @property
    def top_assets(self) -> List[Dict[str, Any]]:
        return self._load("top_assets_json")

    @property
    def goals(self) -> List[Dict[str, Any]]:
        return self._load("goals_json")

    @property
    def expenses_by_category(self) -> List[Dict[str, Any]]:
        return self._load("expenses_by_category_json")
