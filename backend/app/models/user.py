from datetime import datetime

from sqlalchemy import Column, Integer, String, DateTime, Boolean

from app.db.base import Base


class User(Base):
    __tablename__ = "users"

    id         = Column(Integer, primary_key=True, index=True)
    email      = Column(String(254), nullable=False, unique=True, index=True)
    name       = Column(String(120), nullable=True)
    hashed_password = Column(String(200), nullable=True)  # nullable → future SSO-only accounts
    is_active  = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
