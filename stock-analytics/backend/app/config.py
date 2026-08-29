import os
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings, loaded from environment variables with defaults."""
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./stock_data.db")
    YFINANCE_TIMEOUT: int = int(os.getenv("YFINANCE_TIMEOUT", "30"))
    PREDICTION_DAYS: int = int(os.getenv("PREDICTION_DAYS", "5"))
    CORS_ORIGINS: str = os.getenv("CORS_ORIGINS", "http://localhost:5173")
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    # Daily auto-sync: enable/disable and time (HH:MM, local time, after market close)
    AUTO_SYNC_ENABLED: bool = os.getenv("AUTO_SYNC_ENABLED", "true").lower() in ("1", "true", "yes")
    AUTO_SYNC_TIME: str = os.getenv("AUTO_SYNC_TIME", "15:35")

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
