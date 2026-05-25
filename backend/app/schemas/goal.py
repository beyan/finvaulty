from datetime import datetime, date
from typing import Optional, List
from pydantic import BaseModel


class GoalBase(BaseModel):
    name: str
    description: Optional[str] = None
    target_amount: float
    target_date: Optional[date] = None
    inflation_rate: float = 6.0
    icon: Optional[str] = None
    color: Optional[str] = None


class GoalCreate(GoalBase):
    pass


class GoalUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    target_amount: Optional[float] = None
    target_date: Optional[date] = None
    inflation_rate: Optional[float] = None
    icon: Optional[str] = None
    color: Optional[str] = None


class GoalAssetLinkOut(BaseModel):
    id: int
    asset_id: int
    asset_name: Optional[str] = None
    asset_class: Optional[str] = None
    symbol: Optional[str] = None
    current_value: float = 0.0
    allocation_pct: float = 100.0
    allocated_value: float = 0.0        # current_value × allocation_pct / 100

    class Config:
        from_attributes = True


class Goal(GoalBase):
    id: int
    created_at: datetime
    inflation_adjusted_target: float = 0.0
    current_saved: float = 0.0          # sum of allocated values across linked assets
    progress_pct: float = 0.0
    linked_assets: List[GoalAssetLinkOut] = []

    class Config:
        from_attributes = True


class GoalAssetLinkIn(BaseModel):
    """Single asset-link entry with optional allocation percentage."""
    asset_id: int
    allocation_pct: float = 100.0       # 1–100


class GoalLinkRequest(BaseModel):
    links: List[GoalAssetLinkIn] = []
    # Back-compat: accept plain asset_ids list too (treated as 100% allocation)
    asset_ids: Optional[List[int]] = None
