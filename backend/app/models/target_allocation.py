from sqlalchemy import Column, ForeignKey, Integer, String, Float, UniqueConstraint

from app.db.base import Base


class TargetAllocation(Base):
    """
    Per-user target allocation percentage per asset class.
    One row per (user_id, asset_class) pair; target_pct values should sum to ≤ 100.
    """
    __tablename__ = "target_allocations"
    __table_args__ = (
        UniqueConstraint("user_id", "asset_class", name="uq_target_alloc_user_class"),
    )

    id          = Column(Integer, primary_key=True, index=True)
    user_id     = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    asset_class = Column(String(50), nullable=False, index=True)
    target_pct  = Column(Float, nullable=False)          # 0–100
