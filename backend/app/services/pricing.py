"""
Live pricing service for FinVaulty.

Sources used (all free, no API key required):
  - Yahoo Finance (unofficial) — Indian/US equities, REITs, InvITs, gold/silver futures
  - mfapi.in — Mutual Fund NAVs (wraps AMFI)
  - CoinGecko free tier — Crypto prices in INR
"""

import asyncio
import logging
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

YAHOO_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    )
}

# -------------------------------------------------------------------------
# Low-level fetchers
# -------------------------------------------------------------------------

async def _yahoo_price(symbol: str, client: httpx.AsyncClient) -> Optional[float]:
    """Fetch latest market price from Yahoo Finance."""
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
    params = {"interval": "1d", "range": "1d"}
    try:
        resp = await client.get(url, params=params, headers=YAHOO_HEADERS, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        meta = data["chart"]["result"][0]["meta"]
        price = meta.get("regularMarketPrice") or meta.get("previousClose")
        return float(price) if price else None
    except Exception as exc:
        logger.warning("Yahoo Finance fetch failed for %s: %s", symbol, exc)
        return None


async def _amfi_nav(scheme_code: str, client: httpx.AsyncClient) -> Optional[float]:
    """Fetch latest NAV from mfapi.in (wraps official AMFI data)."""
    url = f"https://api.mfapi.in/mf/{scheme_code}/latest"
    try:
        resp = await client.get(url, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        nav = data["data"][0]["nav"]
        return float(nav)
    except Exception as exc:
        logger.warning("AMFI NAV fetch failed for scheme %s: %s", scheme_code, exc)
        return None


async def _coingecko_price(coin_id: str, client: httpx.AsyncClient) -> Optional[float]:
    """Fetch crypto price in INR from CoinGecko free API."""
    url = "https://api.coingecko.com/api/v3/simple/price"
    params = {"ids": coin_id, "vs_currencies": "inr"}
    try:
        resp = await client.get(url, params=params, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        return float(data[coin_id]["inr"])
    except Exception as exc:
        logger.warning("CoinGecko fetch failed for %s: %s", coin_id, exc)
        return None


# -------------------------------------------------------------------------
# Derived prices
# -------------------------------------------------------------------------

async def _gold_price_inr_per_gram(client: httpx.AsyncClient) -> Optional[float]:
    """Gold spot price in INR per gram, derived from USD gold futures + USD/INR."""
    gold_usd_oz, usd_inr = await asyncio.gather(
        _yahoo_price("GC=F", client),
        _yahoo_price("USDINR=X", client),
    )
    if gold_usd_oz and usd_inr:
        return (gold_usd_oz * usd_inr) / 31.1035  # troy oz → gram
    return None


async def _silver_price_inr_per_gram(client: httpx.AsyncClient) -> Optional[float]:
    """Silver spot price in INR per gram."""
    silver_usd_oz, usd_inr = await asyncio.gather(
        _yahoo_price("SI=F", client),
        _yahoo_price("USDINR=X", client),
    )
    if silver_usd_oz and usd_inr:
        return (silver_usd_oz * usd_inr) / 31.1035
    return None


# -------------------------------------------------------------------------
# Public entry point
# -------------------------------------------------------------------------

async def fetch_price(asset_class: str, symbol: str) -> Optional[float]:
    """
    Return the latest price (INR) for a given asset class + symbol/identifier.

    asset_class → symbol convention:
      indian_equity  → NSE ticker (e.g. "RELIANCE")
      mutual_fund    → AMFI scheme code (e.g. "119551")
      crypto         → CoinGecko coin id (e.g. "bitcoin")
      us_equity      → Yahoo ticker (e.g. "AAPL")
      gold / sgb     → anything (symbol ignored; uses GC=F)
      silver         → anything (symbol ignored; uses SI=F)
      reits / invits → NSE ticker
    """
    async with httpx.AsyncClient() as client:
        if asset_class == "indian_equity":
            return await _yahoo_price(f"{symbol}.NS", client)

        if asset_class == "mutual_fund":
            return await _amfi_nav(symbol, client)

        if asset_class == "crypto":
            return await _coingecko_price(symbol.lower(), client)

        if asset_class == "us_equity":
            return await _yahoo_price(symbol, client)

        if asset_class in ("gold", "sgb"):
            return await _gold_price_inr_per_gram(client)

        if asset_class == "silver":
            return await _silver_price_inr_per_gram(client)

        if asset_class in ("reits", "invits"):
            # REITs/InvITs trade on NSE
            return await _yahoo_price(f"{symbol}.NS", client)

    return None


async def bulk_refresh(assets) -> dict:
    """
    Refresh current_price for a list of Asset ORM objects in parallel.
    Returns {asset_id: new_price} for successfully updated assets.
    """
    # Group priceable assets and build tasks
    tasks = {}
    async with httpx.AsyncClient() as client:
        # Fetch gold/silver once to avoid duplicate API calls
        gold_per_gram = None
        silver_per_gram = None
        needs_gold = any(a.asset_class in ("gold", "sgb") for a in assets if a.symbol is not None)
        needs_silver = any(a.asset_class == "silver" for a in assets if a.symbol is not None)
        if needs_gold:
            gold_per_gram = await _gold_price_inr_per_gram(client)
        if needs_silver:
            silver_per_gram = await _silver_price_inr_per_gram(client)

        async def resolve(asset):
            ac = asset.asset_class
            sym = asset.symbol
            if not sym:
                return asset.id, None
            if ac in ("gold", "sgb"):
                return asset.id, gold_per_gram
            if ac == "silver":
                return asset.id, silver_per_gram
            if ac == "indian_equity":
                return asset.id, await _yahoo_price(f"{sym}.NS", client)
            if ac == "mutual_fund":
                return asset.id, await _amfi_nav(sym, client)
            if ac == "crypto":
                return asset.id, await _coingecko_price(sym.lower(), client)
            if ac == "us_equity":
                return asset.id, await _yahoo_price(sym, client)
            if ac in ("reits", "invits"):
                return asset.id, await _yahoo_price(f"{sym}.NS", client)
            return asset.id, None

        results = await asyncio.gather(*(resolve(a) for a in assets))

    return {aid: price for aid, price in results if price is not None}
