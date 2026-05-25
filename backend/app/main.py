from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1.api import router as api_v1_router
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import engine

# Ensure all models are registered with Base before create_all is called
import app.models  # noqa: F401


def _run_migrations() -> None:
    """
    Safe, idempotent column migrations for SQLite.
    SQLite doesn't support ALTER TABLE … ADD COLUMN IF NOT EXISTS,
    so we catch the OperationalError and continue when a column already exists.
    """
    migrations = [
        "ALTER TABLE assets ADD COLUMN isin VARCHAR(20)",
        "ALTER TABLE assets ADD COLUMN kite_instrument_token INTEGER",
        "ALTER TABLE assets ADD COLUMN broker VARCHAR(50)",
        "ALTER TABLE goal_asset_links ADD COLUMN allocation_pct REAL DEFAULT 100.0 NOT NULL",
        "ALTER TABLE categories ADD COLUMN monthly_budget REAL",
        # Recurring contribution fields
        "ALTER TABLE assets ADD COLUMN contribution_amount REAL",
        "ALTER TABLE assets ADD COLUMN contribution_frequency VARCHAR(20)",
        "ALTER TABLE assets ADD COLUMN interest_rate_pct REAL",
        "ALTER TABLE assets ADD COLUMN contribution_start_date DATE",
        "ALTER TABLE assets ADD COLUMN initial_balance REAL",
        "ALTER TABLE assets ADD COLUMN last_calculated_at DATETIME",
        # ── User-centric migration: assign all existing rows to user_id = 1 ──
        # DEFAULT 1 means existing data is preserved and attributed to the
        # first registered user.  New rows always set user_id explicitly.
        "ALTER TABLE transactions ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE categories ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE assets ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE goals ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE portfolio_snapshots ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE financial_reports ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE kite_config ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE target_allocations ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1",
    ]
    with engine.connect() as conn:
        for sql in migrations:
            try:
                conn.execute(text(sql))
                conn.commit()
            except Exception:
                pass  # Column already exists — safe to ignore

        # ── Data cleanup: merge duplicate "EMI" → "EMI & Loans" ─────────────
        # Reassign all transactions from the bare "EMI" category to "EMI & Loans",
        # then delete the orphan category. Safe no-op if either doesn't exist.
        try:
            conn.execute(text("""
                UPDATE transactions
                SET category_id = (
                    SELECT id FROM categories WHERE name = 'EMI & Loans' LIMIT 1
                )
                WHERE category_id = (
                    SELECT id FROM categories WHERE name = 'EMI' LIMIT 1
                )
                AND EXISTS (SELECT 1 FROM categories WHERE name = 'EMI & Loans')
                AND EXISTS (SELECT 1 FROM categories WHERE name = 'EMI')
            """))
            conn.execute(text("""
                DELETE FROM categories
                WHERE name = 'EMI'
                AND EXISTS (SELECT 1 FROM categories WHERE name = 'EMI & Loans')
            """))
            conn.commit()
        except Exception:
            pass


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Create tables for local SQLite if they don't exist yet
    Base.metadata.create_all(bind=engine)

    # Add new columns to existing tables (safe no-op if already present)
    _run_migrations()

    app.include_router(api_v1_router, prefix="/api/v1")

    @app.get("/health", tags=["health"])
    def health_check():
        return {"status": "ok", "app": settings.app_name}

    return app


app = create_app()

