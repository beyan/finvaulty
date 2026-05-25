from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class CategoryShort(BaseModel):
    id: int
    name: str
    type: str

    class Config:
        from_attributes = True


class TransactionBase(BaseModel):
    timestamp: Optional[datetime] = None
    type: str  # "income" or "expense"
    amount: float
    description: Optional[str] = None
    category_id: Optional[int] = None


class TransactionCreate(TransactionBase):
    pass


class Transaction(TransactionBase):
    id: int
    category: Optional[CategoryShort] = None

    class Config:
        from_attributes = True
