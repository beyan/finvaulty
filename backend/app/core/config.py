from functools import lru_cache
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "FinVaulty Backend"
    env: str = "local"

    # Database — override with SQLITE_DB_PATH=/data/finvaulty.db in production
    sqlite_db_path: str = "finvaulty.db"

    # CORS — comma-separated list of allowed frontend origins.
    # Example: CORS_ORIGINS=https://finvaulty.pages.dev,https://yourdomain.com
    cors_origins: str = "http://localhost:5173"

    # Zerodha / KiteConnect (optional)
    kite_api_key: Optional[str] = None
    kite_api_secret: Optional[str] = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
    )

    def allowed_origins(self) -> List[str]:
        """Return the cors_origins string split into a list."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
