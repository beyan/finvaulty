"""
kite_sync.py — Zerodha Kite integration service.

Responsibilities:
  - Build an authenticated KiteConnect client from stored credentials
  - Sync equity holdings → Asset records (upsert by ISIN)
  - Sync MF holdings → Asset records (upsert by tradingsymbol / scheme code)
  - Refresh current_price for Indian equity & MF assets via Kite LTP / NAV
"""

from datetime import datetime, date
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.asset import Asset as AssetModel
from app.models.kite_config import KiteConfig


# ---------------------------------------------------------------------------
# Kite client factory
# ---------------------------------------------------------------------------

def get_kite_client(db: Session, user_id: Optional[int] = None):
    """
    Return an authenticated KiteConnect instance for the given user.
    Raises HTTP 401 if credentials are missing or token is expired.
    """
    try:
        from kiteconnect import KiteConnect
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail="kiteconnect library not installed. Run: pip install kiteconnect",
        )

    q = db.query(KiteConfig)
    if user_id is not None:
        q = q.filter(KiteConfig.user_id == user_id)
    config: Optional[KiteConfig] = q.first()
    if not config:
        raise HTTPException(status_code=401, detail="Kite not configured. Add API key and secret first.")
    if not config.is_token_valid:
        raise HTTPException(
            status_code=401,
            detail="Kite session expired or missing. Please re-login via the Kite settings page.",
        )

    kite = KiteConnect(api_key=config.api_key)
    kite.set_access_token(config.access_token)
    return kite


def generate_login_url(db: Session, user_id: Optional[int] = None) -> str:
    """Return the Kite OAuth login URL for the stored api_key."""
    try:
        from kiteconnect import KiteConnect
    except ImportError:
        raise HTTPException(status_code=503, detail="kiteconnect library not installed.")

    q = db.query(KiteConfig)
    if user_id is not None:
        q = q.filter(KiteConfig.user_id == user_id)
    config: Optional[KiteConfig] = q.first()
    if not config:
        raise HTTPException(status_code=400, detail="Kite API key not configured.")

    kite = KiteConnect(api_key=config.api_key)
    return kite.login_url()


def exchange_token(db: Session, request_token: str, user_id: Optional[int] = None) -> str:
    """
    Exchange a request_token (from OAuth redirect) for an access_token.
    Persists the token and today's date in kite_config.
    Returns the new access_token.
    """
    try:
        from kiteconnect import KiteConnect
    except ImportError:
        raise HTTPException(status_code=503, detail="kiteconnect library not installed.")

    q = db.query(KiteConfig)
    if user_id is not None:
        q = q.filter(KiteConfig.user_id == user_id)
    config: Optional[KiteConfig] = q.first()
    if not config:
        raise HTTPException(status_code=400, detail="Kite API key not configured.")

    kite = KiteConnect(api_key=config.api_key)
    try:
        session_data = kite.generate_session(request_token, api_secret=config.api_secret)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Kite token exchange failed: {exc}")

    config.access_token = session_data["access_token"]
    config.token_date = date.today()
    db.commit()
    return config.access_token


# ---------------------------------------------------------------------------
# Holdings sync
# ---------------------------------------------------------------------------

def sync_holdings(db: Session, kite, user_id: Optional[int] = None) -> Dict[str, int]:
    """
    Fetch equity holdings from Kite and upsert into Asset table.
    - Upsert key: isin (globally unique per stock)
    - Skips holdings with zero quantity
    - Never deletes existing assets
    Returns: { created, updated, skipped }
    """
    try:
        holdings: List[dict] = kite.holdings()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Kite holdings fetch failed: {exc}")

    created = updated = skipped = 0

    for h in holdings:
        qty = (h.get("quantity") or 0) + (h.get("t1_quantity") or 0)
        if qty <= 0:
            skipped += 1
            continue

        isin = h.get("isin")
        exchange = h.get("exchange", "NSE")
        tradingsymbol = h.get("tradingsymbol", "")
        kite_symbol = f"{exchange}:{tradingsymbol}"

        existing: Optional[AssetModel] = None
        base_q = db.query(AssetModel)
        if user_id is not None:
            base_q = base_q.filter(AssetModel.user_id == user_id)
        if isin:
            existing = base_q.filter(AssetModel.isin == isin).first()
        if not existing:
            existing = base_q.filter(AssetModel.symbol == kite_symbol).first()

        if existing:
            existing.quantity = qty
            existing.buy_price = h.get("average_price") or existing.buy_price
            existing.current_price = h.get("last_price") or existing.current_price
            existing.isin = isin or existing.isin
            existing.kite_instrument_token = h.get("instrument_token") or existing.kite_instrument_token
            existing.broker = "Zerodha"
            existing.price_last_updated = datetime.utcnow()
            updated += 1
        else:
            asset = AssetModel(
                user_id=user_id or 1,
                name=tradingsymbol,
                asset_class="indian_equity",
                symbol=kite_symbol,
                exchange=exchange,
                isin=isin,
                kite_instrument_token=h.get("instrument_token"),
                quantity=qty,
                buy_price=h.get("average_price"),
                current_price=h.get("last_price"),
                broker="Zerodha",
                is_active=True,
                price_last_updated=datetime.utcnow(),
            )
            db.add(asset)
            created += 1

    db.commit()
    return {"created": created, "updated": updated, "skipped": skipped}


def sync_mf_holdings(db: Session, kite, user_id: Optional[int] = None) -> Dict[str, int]:
    """
    Fetch mutual fund holdings from Kite and upsert into Asset table.
    - Upsert key: tradingsymbol (AMFI scheme code) since MFs have no ISIN in Kite
    - Skips zero-unit holdings
    """
    try:
        mf_holdings: List[dict] = kite.mf_holdings()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Kite MF holdings fetch failed: {exc}")

    created = updated = skipped = 0

    for h in mf_holdings:
        qty = h.get("quantity") or 0
        if qty <= 0:
            skipped += 1
            continue

        scheme_code = h.get("tradingsymbol", "")
        fund_name = h.get("fund") or scheme_code
        last_nav = h.get("last_price")
        avg_nav = h.get("average_price")
        folio = h.get("folio", "")

        mf_q = db.query(AssetModel).filter(AssetModel.asset_class == "mutual_fund", AssetModel.symbol == scheme_code)
        if user_id is not None:
            mf_q = mf_q.filter(AssetModel.user_id == user_id)
        existing: Optional[AssetModel] = mf_q.first()

        if existing:
            existing.quantity = qty
            existing.buy_price = avg_nav or existing.buy_price
            existing.current_price = last_nav or existing.current_price
            existing.broker = "Zerodha"
            existing.price_last_updated = datetime.utcnow()
            if folio and not existing.notes:
                existing.notes = f"Folio: {folio}"
            updated += 1
        else:
            asset = AssetModel(
                user_id=user_id or 1,
                name=fund_name,
                asset_class="mutual_fund",
                symbol=scheme_code,
                quantity=qty,
                buy_price=avg_nav,
                current_price=last_nav,
                broker="Zerodha",
                is_active=True,
                notes=f"Folio: {folio}" if folio else None,
                price_last_updated=datetime.utcnow(),
            )
            db.add(asset)
            created += 1

    db.commit()
    return {"created": created, "updated": updated, "skipped": skipped}


# ---------------------------------------------------------------------------
# Price refresh via Kite LTP
# ---------------------------------------------------------------------------

def refresh_prices_from_kite(db: Session, kite, user_id: Optional[int] = None) -> Dict[str, int]:
    """
    Refresh current_price for all active Indian equity assets using Kite LTP.
    Batches instruments in groups of 500 (Kite API limit).
    Also refreshes MF NAVs using the last_price from mf_holdings().
    Returns: { equity_updated, mf_updated, errors }
    """
    equity_updated = mf_updated = errors = 0

    # ── Equity via LTP ───────────────────────────────────────────────────
    eq_q = db.query(AssetModel).filter(
        AssetModel.is_active == True,
        AssetModel.asset_class == "indian_equity",
        AssetModel.symbol.isnot(None),
    )
    if user_id is not None:
        eq_q = eq_q.filter(AssetModel.user_id == user_id)
    equity_assets = eq_q.all()

    # Build instrument list for LTP — prefer kite_instrument_token format
    # Kite LTP accepts "NSE:INFY" or "NSE:12345" (token) format
    instrument_map: Dict[str, AssetModel] = {}
    for a in equity_assets:
        key = a.symbol  # "NSE:INFY"
        if key:
            instrument_map[key] = a

    # Batch in groups of 500
    keys = list(instrument_map.keys())
    for i in range(0, len(keys), 500):
        batch = keys[i : i + 500]
        try:
            ltp_data: dict = kite.ltp(batch)
            for instrument_key, data in ltp_data.items():
                asset = instrument_map.get(instrument_key)
                if asset and data.get("last_price"):
                    asset.current_price = data["last_price"]
                    asset.price_last_updated = datetime.utcnow()
                    equity_updated += 1
        except Exception:
            errors += 1

    # ── MF NAV via mf_holdings ───────────────────────────────────────────
    try:
        mf_data: List[dict] = kite.mf_holdings()
        for h in mf_data:
            scheme_code = h.get("tradingsymbol")
            nav = h.get("last_price")
            if scheme_code and nav:
                mf_price_q = db.query(AssetModel).filter(
                    AssetModel.asset_class == "mutual_fund",
                    AssetModel.symbol == scheme_code,
                    AssetModel.is_active == True,
                )
                if user_id is not None:
                    mf_price_q = mf_price_q.filter(AssetModel.user_id == user_id)
                asset = mf_price_q.first()
                if asset:
                    asset.current_price = nav
                    asset.price_last_updated = datetime.utcnow()
                    mf_updated += 1
    except Exception:
        errors += 1

    db.commit()
    return {"equity_updated": equity_updated, "mf_updated": mf_updated, "errors": errors}
