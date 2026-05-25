# FinVaulty — Running the App

## Prerequisites
- Python 3.9+ with pip
- Node.js 18+

---

## Backend

```bash
cd backend

# Create & activate virtual env (first time only)
python3 -m venv .venv
source .venv/bin/activate          # macOS/Linux
# .venv\Scripts\activate           # Windows

# Install dependencies (first time only)
pip install -r requirements.txt

# Start the server
uvicorn app.main:app --reload --port 8000
```

API available at: http://localhost:8000  
Interactive docs: http://localhost:8000/docs

---

## Frontend

```bash
cd frontend

# Install dependencies (first time only)
npm install

# Start dev server
npm run dev
```

App available at: http://localhost:5173

---

## Features

| Feature | Endpoint / Page |
|---------|----------------|
| Dashboard — net worth, allocation chart, cash flow | `/` |
| Asset management — 22 asset classes, live price refresh | `/assets` |
| Transactions — income/expense logging, category charts | `/transactions` |
| Goals — milestones with inflation calculator | `/goals` |
| Bulk Import — Zerodha, Groww, generic CSV/Excel | `/import` |

### Live Price Refresh
Click **Refresh Prices** on the Assets page. Prices are fetched from:
- **Indian equities / REITs / InvITs** → Yahoo Finance (`.NS` suffix)
- **Mutual Funds** → AMFI via mfapi.in (use AMFI scheme code as symbol)
- **Crypto** → CoinGecko (use coin id, e.g. `bitcoin`, `ethereum`)
- **US Stocks** → Yahoo Finance (direct ticker)
- **Gold / SGBs** → Gold futures (GC=F) converted to INR/gram
- **Silver** → Silver futures (SI=F) converted to INR/gram

### Bulk Import Formats
| Format | Required columns |
|--------|----------------|
| Zerodha holdings CSV | Symbol, ISIN, Quantity, Average Price |
| Groww portfolio CSV | Symbol, Quantity, Average Buying Price |
| FinVaulty generic | name, asset_class, quantity, buy_price … |

Download the generic template from the Import page.

---

## Multi-User Migration (future)
The app is built single-user. To add authentication:
1. Add a `User` model with hashed password field
2. Add `user_id` FK to `Asset`, `Goal`, `Transaction`, `Category`
3. Add JWT auth middleware in `app/core/`
4. Filter all DB queries by `current_user.id`
