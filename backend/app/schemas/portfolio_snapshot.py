from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class PortfolioSnapshotBase(BaseModel):
    timestamp: Optional[datetime] = None
    equity_value: float
    cash_balance: float
    net_worth: float


class PortfolioSnapshotCreate(PortfolioSnapshotBase):
    pass


class PortfolioSnapshot(PortfolioSnapshotBase):
    id: int

    class Config:
        from_attributes = True

