from datetime import datetime, date
from sqlalchemy import Column, ForeignKey, Integer, String, Float, Boolean, Date, DateTime
from sqlalchemy.orm import relationship

from app.db.base import Base

# Canonical list of supported asset classes
ASSET_CLASSES = [
    "indian_equity",
    "mutual_fund",
    "real_estate",
    "gold",
    "silver",
    "crypto",
    "epf",
    "ppf",
    "nps",
    "ssy",
    "sgb",
    "us_equity",
    "fixed_deposit",
    "recurring_deposit",
    "bonds",
    "reits",
    "invits",
    "cash",
    "savings_scheme",
    "provident_fund",
    "insurance",
    "other",
]

ASSET_CLASS_LABELS = {
    "indian_equity": "Indian Equity",
    "mutual_fund": "Mutual Funds",
    "real_estate": "Real Estate",
    "gold": "Gold",
    "silver": "Silver",
    "crypto": "Crypto",
    "epf": "EPF",
    "ppf": "PPF",
    "nps": "NPS",
    "ssy": "Sukanya Samriddhi (SSY)",
    "sgb": "Sovereign Gold Bonds (SGBs)",
    "us_equity": "US Stocks",
    "fixed_deposit": "Fixed Deposits",
    "recurring_deposit": "Recurring Deposits",
    "bonds": "Bonds / Debentures",
    "reits": "REITs",
    "invits": "InvITs",
    "cash": "Cash & Bank",
    "savings_scheme": "Small Savings (NSC/KVP)",
    "provident_fund": "Provident Fund",
    "insurance": "Insurance / ULIP",
    "other": "Other",
}

# Which classes support live pricing via symbol lookup
PRICEABLE_CLASSES = {
    "indian_equity": "nse",      # symbol.NS on Yahoo Finance
    "mutual_fund": "amfi",       # AMFI scheme code via mfapi.in
    "crypto": "coingecko",       # CoinGecko coin id
    "us_equity": "yahoo",        # direct Yahoo Finance ticker
    "gold": "gold_inr",          # GC=F + USDINR=X conversion
    "silver": "silver_inr",      # SI=F + USDINR=X conversion
    "sgb": "gold_inr",           # tracks gold price
    "reits": "nse",
    "invits": "nse",
}


class Asset(Base):
    __tablename__ = "assets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    asset_class = Column(String(50), nullable=False)          # one of ASSET_CLASSES
    symbol = Column(String(100), nullable=True)               # ticker / scheme code / coin id
    exchange = Column(String(20), nullable=True)              # NSE / BSE / NASDAQ etc.

    # Kite / broker integration
    isin = Column(String(20), nullable=True, index=True)      # ISIN — upsert key for equity sync
    kite_instrument_token = Column(Integer, nullable=True)    # Kite instrument token for LTP batch
    broker = Column(String(50), nullable=True)                # e.g. "Zerodha", "Groww"

    # Holdings
    quantity = Column(Float, nullable=True)                   # shares / units / grams / sq.ft
    buy_price = Column(Float, nullable=True)                  # average cost per unit (INR)
    buy_date = Column(Date, nullable=True)

    # Pricing
    current_price = Column(Float, nullable=True)              # latest fetched price per unit
    manual_value = Column(Float, nullable=True)               # override for non-priceable assets
    price_last_updated = Column(DateTime, nullable=True)

    # Metadata
    notes = Column(String(500), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Recurring contribution fields (EPF, PPF, NPS, SSY, RD, FD, …)
    contribution_amount = Column(Float, nullable=True)             # amount per period
    contribution_frequency = Column(String(20), nullable=True)     # weekly/monthly/quarterly/yearly
    interest_rate_pct = Column(Float, nullable=True)               # annual interest rate %
    contribution_start_date = Column(Date, nullable=True)          # when contributions started
    initial_balance = Column(Float, nullable=True)                 # pre-existing balance at start date
    last_calculated_at = Column(DateTime, nullable=True)           # last auto-calculation time

    goal_links = relationship("GoalAssetLink", back_populates="asset", cascade="all, delete-orphan")

    # ------------------------------------------------------------------
    # Derived helpers (not stored; computed at runtime)
    # ------------------------------------------------------------------
    @property
    def current_value(self) -> float:
        """Best estimate of current INR value."""
        if self.manual_value is not None:
            return float(self.manual_value)
        if self.quantity is not None and self.current_price is not None:
            return float(self.quantity) * float(self.current_price)
        if self.quantity is not None and self.buy_price is not None:
            return float(self.quantity) * float(self.buy_price)
        return 0.0

    @property
    def invested_value(self) -> float:
        """Cost basis."""
        if self.quantity is not None and self.buy_price is not None:
            return float(self.quantity) * float(self.buy_price)
        return self.current_value

    @property
    def pnl(self) -> float:
        return self.current_value - self.invested_value

    @property
    def pnl_pct(self) -> float:
        if self.invested_value == 0:
            return 0.0
        return (self.pnl / self.invested_value) * 100
