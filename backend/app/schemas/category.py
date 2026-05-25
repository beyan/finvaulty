from typing import Optional
from pydantic import BaseModel


class CategoryBase(BaseModel):
    name: str
    type: str  # "income" or "expense"


class CategoryCreate(CategoryBase):
    pass


class CategoryBudgetUpdate(BaseModel):
    monthly_budget: Optional[float] = None


class Category(CategoryBase):
    id: int
    monthly_budget: Optional[float] = None

    class Config:
        from_attributes = True
