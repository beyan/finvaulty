from sqlalchemy import Column, Float, ForeignKey, Integer, String, Enum, UniqueConstraint

from app.db.base import Base


class CategoryType(str, Enum):  # type: ignore[misc]
    INCOME = "income"
    EXPENSE = "expense"


class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (
        # Each user can have their own category names; cross-user duplicates are fine
        UniqueConstraint("user_id", "name", name="uq_category_user_name"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(100), index=True, nullable=False)
    type = Column(String(20), nullable=False)  # "income" or "expense"
    monthly_budget = Column(Float, nullable=True, default=None)  # optional monthly spend cap
