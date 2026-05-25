from datetime import datetime, date
from typing import Optional
from pydantic import BaseModel, Field


class AssetBase(BaseModel):
    name: str
    asset_class: str
    symbol: Optional[str] = None
    exchange: Optional[str] = None
    quantity: Optional[float] = None
    buy_price: Optional[float] = None
    buy_date: Optional[date] = None
    manual_value: Optional[float] = None
    notes: Optional[str] = None
    is_active: bool = True
    # Recurring contribution fields
    contribution_amount: Optional[float] = None
    contribution_frequency: Optional[str] = None   # weekly/monthly/quarterly/yearly
    interest_rate_pct: Optional[float] = None
    contribution_start_date: Optional[date] = None
    initial_balance: Optional[float] = None


class AssetCreate(AssetBase):
    pass


class AssetUpdate(BaseModel):
    name: Optional[str] = None
    asset_class: Optional[str] = None
    symbol: Optional[str] = None
    exchange: Optional[str] = None
    quantity: Optional[float] = None
    buy_price: Optional[float] = None
    buy_date: Optional[date] = None
    manual_value: Optional[float] = None
    current_price: Optional[float] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None
    # Recurring fields
    contribution_amount: Optional[float] = None
    contribution_frequency: Optional[str] = None
    interest_rate_pct: Optional[float] = None
    contribution_start_date: Optional[date] = None
    initial_balance: Optional[float] = None


class Asset(AssetBase):
    id: int
    current_price: Optional[float] = None
    price_last_updated: Optional[datetime] = None
    last_calculated_at: Optional[datetime] = None
    created_at: datetime

    # Computed
    current_value: float = 0.0
    invested_value: float = 0.0
    pnl: float = 0.0
    pnl_pct: float = 0.0

    class Config:
        from_attributes = True

    @classmethod
    def from_orm_with_computed(cls, obj):
        data = {
            "id": obj.id,
            "name": obj.name,
            "asset_class": obj.asset_class,
            "symbol": obj.symbol,
            "exchange": obj.exchange,
            "quantity": obj.quantity,
            "buy_price": obj.buy_price,
            "buy_date": obj.buy_date,
            "manual_value": obj.manual_value,
            "notes": obj.notes,
            "is_active": obj.is_active,
            "current_price": obj.current_price,
            "price_last_updated": obj.price_last_updated,
            "created_at": obj.created_at,
            "current_value": obj.current_value,
            "invested_value": obj.invested_value,
            "pnl": obj.pnl,
            "pnl_pct": obj.pnl_pct,
            # Recurring fields
            "contribution_amount": obj.contribution_amount,
            "contribution_frequency": obj.contribution_frequency,
            "interest_rate_pct": obj.interest_rate_pct,
            "contribution_start_date": obj.contribution_start_date,
            "initial_balance": obj.initial_balance,
            "last_calculated_at": obj.last_calculated_at,
        }
        return cls(**data)
