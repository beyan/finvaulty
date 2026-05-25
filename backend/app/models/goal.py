from datetime import datetime, date
from sqlalchemy import Column, Integer, String, Float, Date, DateTime, ForeignKey
from sqlalchemy.orm import relationship

from app.db.base import Base


class Goal(Base):
    __tablename__ = "goals"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    description = Column(String(500), nullable=True)
    target_amount = Column(Float, nullable=False)             # base amount in INR (today's value)
    target_date = Column(Date, nullable=True)
    inflation_rate = Column(Float, default=6.0)              # annual % to inflate target
    icon = Column(String(50), nullable=True)                  # emoji e.g. 🏠 🎓 ✈️
    color = Column(String(20), nullable=True)                 # hex color for card
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    linked_assets = relationship(
        "GoalAssetLink",
        back_populates="goal",
        cascade="all, delete-orphan",
    )

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------
    def inflation_adjusted_target(self) -> float:
        """Future value of target_amount accounting for inflation until target_date."""
        if self.target_date is None:
            return float(self.target_amount)
        today = date.today()
        years = max((self.target_date - today).days / 365.25, 0)
        rate = float(self.inflation_rate or 0) / 100
        return float(self.target_amount) * ((1 + rate) ** years)


class GoalAssetLink(Base):
    __tablename__ = "goal_asset_links"

    id = Column(Integer, primary_key=True, index=True)
    goal_id = Column(Integer, ForeignKey("goals.id", ondelete="CASCADE"), nullable=False)
    asset_id = Column(Integer, ForeignKey("assets.id", ondelete="CASCADE"), nullable=False)
    allocation_pct = Column(Float, default=100.0, nullable=False)
    # ^ What fraction of this asset's current_value counts toward this goal.
    # 100 = the whole asset; 50 = half (useful when one MF serves multiple goals).

    goal = relationship("Goal", back_populates="linked_assets")
    asset = relationship("Asset", back_populates="goal_links")

    @property
    def allocated_value(self) -> float:
        if self.asset is None:
            return 0.0
        return self.asset.current_value * (self.allocation_pct / 100.0)
