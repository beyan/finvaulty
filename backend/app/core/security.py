"""
security.py — password hashing and JWT helpers.

Uses:
  - bcrypt  (pip install bcrypt)       for password hashing
  - PyJWT   (pip install PyJWT)        for JWT encoding / decoding
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt

# ── Secret key ────────────────────────────────────────────────────────────────
# In production set SECRET_KEY in your .env file.  A random fallback is used
# for local-first single-user use so startup never fails.
_SECRET_KEY: str = os.environ.get(
    "SECRET_KEY",
    "finvaulty-local-insecure-secret-change-me-in-production",
)
_ALGORITHM       = "HS256"
_TOKEN_EXPIRE_DAYS = 30   # long-lived tokens for local-first desktop app


# ── Password helpers ──────────────────────────────────────────────────────────

def hash_password(plain: str) -> str:
    """Return a bcrypt hash of *plain*."""
    return bcrypt.hashpw(plain.encode(), bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    """Return True if *plain* matches *hashed*."""
    try:
        return bcrypt.checkpw(plain.encode(), hashed.encode())
    except Exception:
        return False


# ── JWT helpers ───────────────────────────────────────────────────────────────

def create_access_token(user_id: int, email: str) -> str:
    """Return a signed JWT valid for *_TOKEN_EXPIRE_DAYS* days."""
    now     = datetime.now(tz=timezone.utc)
    payload = {
        "sub":   str(user_id),
        "email": email,
        "iat":   now,
        "exp":   now + timedelta(days=_TOKEN_EXPIRE_DAYS),
    }
    return jwt.encode(payload, _SECRET_KEY, algorithm=_ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    """
    Decode and verify a JWT.  Returns the payload dict or None if invalid/expired.
    """
    try:
        return jwt.decode(token, _SECRET_KEY, algorithms=[_ALGORITHM])
    except jwt.PyJWTError:
        return None
