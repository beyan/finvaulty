from datetime import datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer

from app.db.base import Base


class PortfolioSnapshot(Base):
    __tablename__ = "portfolio_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True, nullable=False)

    # Aggregated values at a point in time
    equity_value = Column(Float, nullable=False)  # Zerodha holdings total
    cash_balance = Column(Float, nullable=False)  # Manual cash/bank balance
    net_worth = Column(Float, nullable=False)  # equity_value + cash_balance

