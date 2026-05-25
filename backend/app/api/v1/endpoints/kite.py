"""
kite.py — Zerodha Kite API integration endpoints.

Daily OAuth flow:
  1. POST /kite/config       — save api_key + api_secret (one-time setup)
  2. GET  /kite/login-url    — get the OAuth URL to open in browser
  3. POST /kite/session      — exchange request_token for access_token (daily)
  4. POST /kite/sync         — full holdings sync (equity + MF)
  5. POST /kite/prices/refresh — update LTP prices for existing assets
  6. GET  /kite/status       — check connection state
"""

from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.kite_config import KiteConfig
from app.models.user import User
from app.services.kite_sync import (
    exchange_token,
    generate_login_url,
    get_kite_client,
    refresh_prices_from_kite,
    sync_holdings,
    sync_mf_holdings,
)

router = APIRouter()


# ── Pydantic request schemas ───────────────────────────────────────────────────

class KiteConfigRequest(BaseModel):
    api_key: str
    api_secret: str


class KiteSessionRequest(BaseModel):
    request_token: str


# ── Status ─────────────────────────────────────────────────────────────────────

@router.get("/status")
def kite_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    config: Optional[KiteConfig] = (
        db.query(KiteConfig).filter(KiteConfig.user_id == current_user.id).first()
    )
    if not config:
        return {"configured": False, "token_valid": False, "api_key": None, "token_date": None}
    return {
        "configured": True,
        "token_valid": config.is_token_valid,
        "api_key": config.api_key,
        "token_date": config.token_date.isoformat() if config.token_date else None,
    }


# ── Config (one-time setup) ────────────────────────────────────────────────────

@router.post("/config")
def save_config(
    payload: KiteConfigRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    config: Optional[KiteConfig] = (
        db.query(KiteConfig).filter(KiteConfig.user_id == current_user.id).first()
    )
    if config:
        config.api_key = payload.api_key
        config.api_secret = payload.api_secret
        config.access_token = None
        config.token_date = None
    else:
        config = KiteConfig(
            user_id=current_user.id,
            api_key=payload.api_key,
            api_secret=payload.api_secret,
        )
        db.add(config)
    db.commit()
    return {"ok": True, "message": "Kite credentials saved. Now get the login URL to authorize."}


# ── OAuth flow ─────────────────────────────────────────────────────────────────

@router.get("/login-url")
def get_login_url(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, str]:
    url = generate_login_url(db, user_id=current_user.id)
    return {
        "login_url": url,
        "instructions": (
            "Open the login_url in your browser. After authorizing, "
            "copy the 'request_token' value from the redirect URL's query string "
            "and paste it into the Kite settings page."
        ),
    }


@router.post("/session")
def create_session(
    payload: KiteSessionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    token = exchange_token(db, payload.request_token, user_id=current_user.id)
    return {
        "ok": True,
        "message": "Kite session established successfully. Token is valid for today.",
        "access_token_preview": f"{token[:8]}…",
    }


# ── Sync ───────────────────────────────────────────────────────────────────────

@router.post("/sync")
def sync_all(
    include_mf: bool = True,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    kite = get_kite_client(db, user_id=current_user.id)
    eq_result = sync_holdings(db, kite, user_id=current_user.id)
    mf_result = {"created": 0, "updated": 0, "skipped": 0}
    if include_mf:
        mf_result = sync_mf_holdings(db, kite, user_id=current_user.id)
    return {
        "ok": True,
        "equity": eq_result,
        "mutual_funds": mf_result,
        "total_created": eq_result["created"] + mf_result["created"],
        "total_updated": eq_result["updated"] + mf_result["updated"],
    }


@router.post("/sync/equity")
def sync_equity_only(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    kite = get_kite_client(db, user_id=current_user.id)
    result = sync_holdings(db, kite, user_id=current_user.id)
    return {"ok": True, **result}


@router.post("/sync/mf")
def sync_mf_only(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    kite = get_kite_client(db, user_id=current_user.id)
    result = sync_mf_holdings(db, kite, user_id=current_user.id)
    return {"ok": True, **result}


# ── Price refresh ──────────────────────────────────────────────────────────────

@router.post("/prices/refresh")
def refresh_prices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    kite = get_kite_client(db, user_id=current_user.id)
    result = refresh_prices_from_kite(db, kite, user_id=current_user.id)
    return {"ok": True, **result}
