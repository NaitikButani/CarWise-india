"""
CONFIGURATION MODULE
Loads environment variables (.env) for MongoDB Atlas, external car APIs,
and configurable USD -> INR exchange rate for global non-India car listings.
"""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

# Always resolve backend/.env regardless of which folder uvicorn is launched from
ENV_FILE_PATH = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "indian_car_finder"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    carsxe_api_key: str = ""
    autodev_api_key: str = ""
    gemini_api_key: str = ""
    # Configurable exchange rate used to convert international car prices to INR
    usd_to_inr_rate: float = 84.5

    model_config = SettingsConfigDict(env_file=str(ENV_FILE_PATH), env_file_encoding="utf-8-sig", extra="ignore")

    @property
    def cors_origins_list(self) -> list[str]:
        """Split comma-separated CORS origins into a clean Python list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
