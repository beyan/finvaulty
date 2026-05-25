"""
CSV / Excel import parser for FinVaulty.

Supports (asset imports):
  - Zerodha holdings CSV  (Console → Portfolio → Holdings → Download)
  - Groww portfolio CSV   (Groww → Stocks → Download)
  - Generic template      (FinVaulty custom template)

Supports (bank statement imports):
  - HDFC Bank statement CSV
  - ICICI Bank statement CSV
  - SBI Bank statement CSV
  - Axis Bank statement CSV
  - Generic bank template (date, description, debit, credit)
"""

import io
from datetime import date
from typing import List, Dict, Any, Tuple, Optional

try:
    import pandas as pd
    PANDAS_AVAILABLE = True
except ImportError:
    PANDAS_AVAILABLE = False


# ---------------------------------------------------------------------------
# Format detection helpers
# ---------------------------------------------------------------------------

ZERODHA_COLUMNS = {"symbol", "isin", "quantity", "average price"}
GROWW_COLUMNS = {"symbol", "quantity", "average buying price"}
GENERIC_COLUMNS = {"name", "asset_class", "quantity", "buy_price"}


def _detect_format(columns: List[str]) -> str:
    lower = {c.lower().strip() for c in columns}
    if ZERODHA_COLUMNS.issubset(lower):
        return "zerodha"
    if GROWW_COLUMNS.issubset(lower):
        return "groww"
    if GENERIC_COLUMNS.issubset(lower):
        return "generic"
    return "unknown"


# ---------------------------------------------------------------------------
# Row normalizers
# ---------------------------------------------------------------------------

def _parse_zerodha_row(row: Dict) -> Dict[str, Any]:
    low = {k.lower().strip(): v for k, v in row.items()}
    return {
        "name": str(low.get("symbol", "")).strip(),
        "asset_class": "indian_equity",
        "symbol": str(low.get("symbol", "")).strip(),
        "exchange": "NSE",
        "quantity": _safe_float(low.get("quantity")),
        "buy_price": _safe_float(low.get("average price")),
        "buy_date": None,
        "manual_value": None,
        "notes": f"Imported from Zerodha. ISIN: {low.get('isin', '')}",
    }


def _parse_groww_row(row: Dict) -> Dict[str, Any]:
    low = {k.lower().strip(): v for k, v in row.items()}
    return {
        "name": str(low.get("symbol", "")).strip(),
        "asset_class": "indian_equity",
        "symbol": str(low.get("symbol", "")).strip(),
        "exchange": "NSE",
        "quantity": _safe_float(low.get("quantity")),
        "buy_price": _safe_float(low.get("average buying price")),
        "buy_date": None,
        "manual_value": None,
        "notes": "Imported from Groww.",
    }


def _parse_generic_row(row: Dict) -> Dict[str, Any]:
    low = {k.lower().strip(): v for k, v in row.items()}
    return {
        "name": str(low.get("name", "")).strip(),
        "asset_class": str(low.get("asset_class", "other")).strip().lower(),
        "symbol": str(low.get("symbol", "") or "").strip() or None,
        "exchange": str(low.get("exchange", "") or "").strip() or None,
        "quantity": _safe_float(low.get("quantity")),
        "buy_price": _safe_float(low.get("buy_price")),
        "buy_date": _safe_date(low.get("buy_date")),
        "manual_value": _safe_float(low.get("manual_value")),
        "notes": str(low.get("notes", "") or "").strip() or None,
    }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _safe_float(val) -> Optional[float]:
    if val is None or str(val).strip() in ("", "-", "N/A", "nan"):
        return None
    try:
        return float(str(val).replace(",", "").strip())
    except (ValueError, TypeError):
        return None


def _safe_date(val) -> Optional[date]:
    if val is None or str(val).strip() in ("", "-", "N/A", "nan"):
        return None
    if PANDAS_AVAILABLE:
        try:
            ts = pd.to_datetime(str(val), dayfirst=True, errors="coerce")
            if pd.isna(ts):
                return None
            return ts.date()
        except Exception:
            pass
    return None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def parse_file(content: bytes, filename: str) -> Tuple[str, List[Dict[str, Any]]]:
    """
    Parse uploaded file bytes.

    Returns (detected_format, list_of_normalized_rows).
    Each row dict maps directly to AssetCreate fields.
    Raises ValueError for unsupported formats or missing pandas.
    """
    if not PANDAS_AVAILABLE:
        raise ValueError("pandas is not installed. Run: pip install pandas openpyxl")

    ext = filename.lower().rsplit(".", 1)[-1]

    if ext in ("csv", "txt"):
        df = pd.read_csv(io.BytesIO(content), dtype=str)
    elif ext in ("xlsx", "xls"):
        df = pd.read_excel(io.BytesIO(content), dtype=str)
    else:
        raise ValueError(f"Unsupported file type: .{ext}")

    df.columns = df.columns.str.strip()
    fmt = _detect_format(list(df.columns))

    parsers = {
        "zerodha": _parse_zerodha_row,
        "groww": _parse_groww_row,
        "generic": _parse_generic_row,
    }

    if fmt not in parsers:
        # Provide a helpful list of detected columns for debugging
        raise ValueError(
            f"Could not detect file format. Columns found: {list(df.columns)}. "
            "Expected one of: Zerodha holdings, Groww portfolio, or FinVaulty generic template."
        )

    parser = parsers[fmt]
    rows = []
    for _, row in df.iterrows():
        parsed = parser(row.to_dict())
        # Skip completely empty rows
        if parsed.get("name"):
            rows.append(parsed)

    return fmt, rows


def generic_template_csv() -> str:
    """Return a CSV string of the FinVaulty generic import template."""
    header = "name,asset_class,symbol,exchange,quantity,buy_price,buy_date,manual_value,notes"
    example_rows = [
        "Reliance Industries,indian_equity,RELIANCE,NSE,10,2500,,, ",
        "SBI Blue Chip Fund,mutual_fund,119551,,100,45.50,2023-01-15,, ",
        "Bitcoin,crypto,bitcoin,,0.05,,,500000,Bought on WazirX",
        "Home Loan Property,real_estate,,,,,,8500000,2BHK Bangalore",
        "Gold Coins,gold,,,50,,,,50g physical gold at home",
        "PPF Account,ppf,,,,,,,FY24 balance",
        "HDFC FD,fixed_deposit,,,,,2024-04-01,200000,Matures Apr 2026",
    ]
    return header + "\n" + "\n".join(example_rows)


# ---------------------------------------------------------------------------
# Bank statement parsing
# ---------------------------------------------------------------------------

# Column signatures for each bank (lowercase, stripped)
_BANK_SIGNATURES: List[Tuple[str, set]] = [
    ("hdfc",  {"date", "narration", "withdrawal amt.", "deposit amt."}),
    ("icici", {"transaction date", "transaction remarks", "withdrawal amount (inr )", "deposit amount (inr )"}),
    ("icici", {"value date", "transaction remarks", "withdrawal amount (inr )", "deposit amount (inr )"}),
    ("sbi",   {"txn date", "description", "debit", "credit", "balance"}),
    ("axis",  {"tran date", "particulars", "dr", "cr"}),
    ("kotak", {"transaction date", "description", "debit", "credit", "balance"}),
    ("generic_bank", {"date", "description", "debit", "credit"}),
    ("generic_bank", {"date", "description", "amount", "type"}),
]


def _detect_bank_format(columns: List[str]) -> str:
    lower = {c.lower().strip() for c in columns}
    for bank, sig in _BANK_SIGNATURES:
        if sig.issubset(lower):
            return bank
    return "unknown"


def _norm_bank_row(date_val: str, desc: str, debit: Optional[float], credit: Optional[float]) -> Optional[Dict[str, Any]]:
    """Return a normalised transaction dict, or None if the row should be skipped."""
    parsed_date = _safe_date(date_val)
    if parsed_date is None:
        return None

    amount: Optional[float] = None
    tx_type: Optional[str] = None

    if credit and credit > 0:
        amount = credit
        tx_type = "income"
    elif debit and debit > 0:
        amount = debit
        tx_type = "expense"
    else:
        return None  # zero-value row

    return {
        "date": str(parsed_date),
        "description": (desc or "").strip() or "—",
        "amount": round(amount, 2),
        "type": tx_type,
    }


def _parse_hdfc_row(row: Dict) -> Optional[Dict[str, Any]]:
    low = {k.lower().strip(): v for k, v in row.items()}
    return _norm_bank_row(
        date_val=str(low.get("date", "")),
        desc=str(low.get("narration", "")),
        debit=_safe_float(low.get("withdrawal amt.")),
        credit=_safe_float(low.get("deposit amt.")),
    )


def _parse_icici_row(row: Dict) -> Optional[Dict[str, Any]]:
    low = {k.lower().strip(): v for k, v in row.items()}
    date_val = low.get("transaction date") or low.get("value date", "")
    return _norm_bank_row(
        date_val=str(date_val),
        desc=str(low.get("transaction remarks", "")),
        debit=_safe_float(low.get("withdrawal amount (inr )")),
        credit=_safe_float(low.get("deposit amount (inr )")),
    )


def _parse_sbi_row(row: Dict) -> Optional[Dict[str, Any]]:
    low = {k.lower().strip(): v for k, v in row.items()}
    return _norm_bank_row(
        date_val=str(low.get("txn date", "")),
        desc=str(low.get("description", "")),
        debit=_safe_float(low.get("debit")),
        credit=_safe_float(low.get("credit")),
    )


def _parse_axis_row(row: Dict) -> Optional[Dict[str, Any]]:
    low = {k.lower().strip(): v for k, v in row.items()}
    return _norm_bank_row(
        date_val=str(low.get("tran date", "")),
        desc=str(low.get("particulars", "")),
        debit=_safe_float(low.get("dr")),
        credit=_safe_float(low.get("cr")),
    )


def _parse_kotak_row(row: Dict) -> Optional[Dict[str, Any]]:
    low = {k.lower().strip(): v for k, v in row.items()}
    return _norm_bank_row(
        date_val=str(low.get("transaction date", "")),
        desc=str(low.get("description", "")),
        debit=_safe_float(low.get("debit")),
        credit=_safe_float(low.get("credit")),
    )


def _parse_generic_bank_row(row: Dict) -> Optional[Dict[str, Any]]:
    low = {k.lower().strip(): v for k, v in row.items()}
    # Support either debit/credit columns or a single amount+type column
    if "debit" in low or "credit" in low:
        return _norm_bank_row(
            date_val=str(low.get("date", "")),
            desc=str(low.get("description", "")),
            debit=_safe_float(low.get("debit")),
            credit=_safe_float(low.get("credit")),
        )
    else:
        amount = _safe_float(low.get("amount"))
        tx_type = str(low.get("type", "")).strip().lower()
        if amount is None or tx_type not in ("income", "expense"):
            return None
        parsed_date = _safe_date(str(low.get("date", "")))
        if parsed_date is None:
            return None
        return {
            "date": str(parsed_date),
            "description": (str(low.get("description", "")).strip()) or "—",
            "amount": round(amount, 2),
            "type": tx_type,
        }


_BANK_PARSERS = {
    "hdfc": _parse_hdfc_row,
    "icici": _parse_icici_row,
    "sbi": _parse_sbi_row,
    "axis": _parse_axis_row,
    "kotak": _parse_kotak_row,
    "generic_bank": _parse_generic_bank_row,
}

_BANK_FORMAT_LABELS = {
    "hdfc": "HDFC Bank",
    "icici": "ICICI Bank",
    "sbi": "SBI",
    "axis": "Axis Bank",
    "kotak": "Kotak Bank",
    "generic_bank": "Generic Bank Template",
}


def parse_bank_statement(content: bytes, filename: str) -> Tuple[str, List[Dict[str, Any]]]:
    """
    Parse a bank statement CSV/Excel.

    Returns (detected_bank, list_of_normalised_transaction_dicts).
    Each dict has: date (str), description, amount (float), type ('income'|'expense').
    Raises ValueError for unsupported formats.
    """
    if not PANDAS_AVAILABLE:
        raise ValueError("pandas is not installed. Run: pip install pandas openpyxl")

    ext = filename.lower().rsplit(".", 1)[-1]

    if ext in ("csv", "txt"):
        # Try reading with common header-skip values; HDFC/SBI often have junk rows on top
        df = _read_csv_smart(content)
    elif ext in ("xlsx", "xls"):
        df = pd.read_excel(io.BytesIO(content), dtype=str)
        df.columns = df.columns.str.strip()
    else:
        raise ValueError(f"Unsupported file type: .{ext}")

    bank = _detect_bank_format(list(df.columns))
    if bank == "unknown":
        raise ValueError(
            f"Could not detect bank format. Columns found: {list(df.columns)}. "
            "Supported: HDFC, ICICI, SBI, Axis, Kotak, or FinVaulty generic bank template."
        )

    parser = _BANK_PARSERS[bank]
    rows: List[Dict[str, Any]] = []
    for _, row in df.iterrows():
        parsed = parser(row.to_dict())
        if parsed:
            rows.append(parsed)

    return bank, rows


def _read_csv_smart(content: bytes) -> "pd.DataFrame":
    """Try reading a CSV; if the first attempt yields unknown columns, skip header rows."""
    for skip in range(0, 8):
        try:
            df = pd.read_csv(io.BytesIO(content), dtype=str, skiprows=skip)
            df.columns = df.columns.str.strip()
            bank = _detect_bank_format(list(df.columns))
            if bank != "unknown":
                return df
        except Exception:
            pass
    # Fall back to no-skip
    df = pd.read_csv(io.BytesIO(content), dtype=str)
    df.columns = df.columns.str.strip()
    return df


def bank_statement_template_csv() -> str:
    """Return a generic bank statement CSV template."""
    header = "date,description,debit,credit"
    example_rows = [
        "2024-04-01,Salary Credit,,85000",
        "2024-04-03,Amazon Purchase,1299,",
        "2024-04-05,Electricity Bill,2100,",
        "2024-04-10,Freelance Payment,,25000",
        "2024-04-15,Grocery - DMart,3450,",
    ]
    return header + "\n" + "\n".join(example_rows)
