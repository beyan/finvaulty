# FinVaulty Backend

Backend API for FinVaulty: a local-first personal finance app. Built with **FastAPI**, **SQLAlchemy**, and **SQLite**. Tracks categories, income/expense transactions, and provides a dashboard summary (net worth, cash balance, expense breakdown). Zerodha/Kite integration is planned via config placeholders.

---

## Overview

| Layer | Purpose |
|-------|--------|
| **FastAPI** | HTTP API, CORS, route mounting |
| **SQLAlchemy** | ORM, engine, session, table creation |
| **Pydantic** | Request/response schemas and validation |
| **SQLite** | Single-file database (default: `finvaulty.db`) |

The app exposes a versioned API under `/api/v1` and a health check at `/health`. The frontend (Vite/React) is allowed via CORS at `http://localhost:5173`.

---

## Project Structure

```
backend/
├── app/
│   ├── main.py              # FastAPI app factory, CORS, table creation, router
│   ├── core/
│   │   └── config.py        # Settings (env, DB path, Zerodha placeholders)
│   ├── db/
│   │   ├── base.py          # SQLAlchemy declarative Base
│   │   └── session.py       # Engine, SessionLocal, get_db dependency
│   ├── models/              # SQLAlchemy ORM models
│   │   ├── category.py
│   │   ├── transaction.py
│   │   └── portfolio_snapshot.py
│   ├── schemas/             # Pydantic request/response models
│   │   ├── category.py
│   │   └── transaction.py
│   └── api/
│       └── v1/
│           ├── api.py       # Root v1 router, mounts categories, transactions, dashboard
│           └── endpoints/
│               ├── categories.py
│               ├── transactions.py
│               └── dashboard.py
├── requirements.txt
└── BACKEND.md               # This file
```

---

## Configuration

**File:** `app/core/config.py`

- Uses **pydantic-settings** with a `.env` file (optional).
- **Settings:**
  - `app_name`: Default `"FinVaulty Backend"`.
  - `env`: Default `"local"`.
  - `sqlite_db_path`: Default `"finvaulty.db"` (relative to process cwd).
  - `kite_api_key` / `kite_api_secret`: Optional; for future Zerodha/Kite Connect.
- `get_settings()` is cached with `@lru_cache` so config is loaded once.

---

## Database

**Engine:** `app/db/session.py`

- URL: `sqlite:///{sqlite_db_path}` from settings.
- `check_same_thread=False` so FastAPI can use the same engine across requests.
- `SessionLocal` is the session factory; **`get_db()`** yields a session per request and closes it in a `finally` block (FastAPI dependency).

**Tables:** Created at startup via `Base.metadata.create_all(bind=engine)` in `main.py`.

---

## Models (SQLAlchemy)

### Category (`app/models/category.py`)

- **Table:** `categories`
- **Columns:** `id` (PK), `name` (unique, indexed), `type` (`"income"` | `"expense"`).

### Transaction (`app/models/transaction.py`)

- **Table:** `transactions`
- **Columns:** `id`, `timestamp` (default `datetime.utcnow`), `type`, `amount`, `description`, `category_id` (FK to `categories.id`).
- **Relationship:** `category` → `Category`.

### PortfolioSnapshot (`app/models/portfolio_snapshot.py`)

- **Table:** `portfolio_snapshots`
- **Columns:** `id`, `timestamp`, `equity_value`, `cash_balance`, `net_worth`.
- Reserved for future time-series snapshots (e.g. net worth over time); not yet used by the main API logic.

---

## Schemas (Pydantic)

Used for request bodies and response models.

### Category (`app/schemas/category.py`)

- **CategoryBase:** `name`, `type`
- **CategoryCreate:** same (for POST body)
- **Category:** adds `id`; `from_attributes = True` for ORM → JSON

### Transaction (`app/schemas/transaction.py`)

- **TransactionBase:** `timestamp` (optional), `type`, `amount`, `description` (optional), `category_id` (optional)
- **TransactionCreate:** same (for POST body)
- **Transaction:** adds `id`; `from_attributes = True`

---

## API Endpoints

Base URL for v1: **`/api/v1`**. All responses JSON unless noted.

### Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Returns `{"status": "ok", "app": "<app_name>"}` |

### Categories

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/categories/` | List all categories (ordered by name). Response: `List[Category]`. |
| POST | `/api/v1/categories/` | Create category. Body: `CategoryCreate`. 400 if name already exists. Response: `Category`. |

### Transactions

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/transactions/` | List all transactions (newest first). Response: `List[Transaction]`. |
| POST | `/api/v1/transactions/` | Create transaction. Body: `TransactionCreate`. If `timestamp` is omitted, server sets it to `datetime.utcnow()`. Response: `Transaction`. |
| GET | `/api/v1/transactions/summary` | Aggregates: `income_total`, `expense_total`, `cash_balance`, `expenses_by_category` (list of `{name, value}`). |

### Dashboard

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/dashboard/summary` | Single summary for the main dashboard: `net_worth`, `cash_balance`, `equity_value` (placeholder 0), `portfolio_series` (e.g. `[{"date": "Now", "value": net_worth}]`), `expenses_by_category`. |

---

## How the summary endpoints work

- **Dashboard summary:** Sums income and expense from `transactions`, computes `cash_balance = income_total - expense_total`, sets `equity_value = 0`, `net_worth = equity_value + cash_balance`. Expense breakdown is from a join of `transactions` and `categories` grouped by category (expense type only).
- **Transactions summary:** Same income/expense totals and cash balance; same expense-by-category aggregation. Used by the frontend for savings rate and related UI.

---

## Running the backend

1. **Create and activate a virtualenv (recommended):**

   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate   # Windows: .venv\Scripts\activate
   ```

2. **Install dependencies:**

   ```bash
   pip install -r requirements.txt
   ```

3. **Start the server:**

   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```

   Or with reload during development:

   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```

4. **Optional:** Add a `.env` in `backend/` to override `sqlite_db_path`, `app_name`, or Zerodha placeholders.

---

## Dependencies (`requirements.txt`)

- **fastapi** – Web framework
- **uvicorn[standard]** – ASGI server
- **SQLAlchemy** – ORM and DB engine
- **pydantic** – Data validation and schemas
- **pydantic-settings** – Settings from env/`.env`
- **python-dotenv** – Load `.env` (used by pydantic-settings when configured)

---

## Frontend integration

The React frontend calls:

- `GET /api/v1/dashboard/summary` – main dashboard metrics and charts
- `GET /api/v1/categories/` – category list and defaults
- `POST /api/v1/categories/` – create default categories when empty
- `GET /api/v1/transactions/summary` – income/expense totals and savings rate
- `POST /api/v1/transactions/` – log income/expense entries

Base URL is typically `http://localhost:8000` (overridable via frontend env, e.g. `VITE_API_BASE_URL`).
