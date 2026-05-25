from datetime import datetime, date
from sqlalchemy import Column, ForeignKey, Integer, String, Date, DateTime
from app.db.base import Base


class KiteConfig(Base):
    """
    Per-user Kite API credentials and session token.
    One row per user (looked up by user_id, not hardcoded id=1).

    Flow:
      1. User saves api_key + api_secret via POST /kite/config
      2. GET /kite/login-url  → returns kite.login_url() for the user to open
      3. User completes OAuth on Kite → redirect URL contains ?request_token=xxx
      4. POST /kite/session { request_token } → backend calls generate_session()
         and persists the access_token + today's date
      5. Token is valid until 6 AM IST next day; user repeats step 2-4 daily.
    """
    __tablename__ = "kite_config"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True, index=True)
    api_key = Column(String(100), nullable=False)
    api_secret = Column(String(100), nullable=False)
    access_token = Column(String(500), nullable=True)          # Session token from Kite
    token_date = Column(Date, nullable=True)                   # Date token was generated
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    @property
    def is_token_valid(self) -> bool:
        """True if we have a token that was generated today (IST)."""
        if not self.access_token or not self.token_date:
            return False
        return self.token_date == date.today()
