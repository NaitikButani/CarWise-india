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
    youtube_api_key: str = ""
    google_places_api_key: str = ""
    showroom_city: str = "Mumbai"
    # Automatic Price Update & Surepass Car Price Check API (kept strictly on server)
    admin_password: str = "CarWise@Admin2026"
    cron_secret: str = "CarWise@Cron2026"
    price_provider: str = "surepass"
    surepass_api_token: str = ""
    surepass_car_price_url: str = "https://kyc-api.surepass.io/api/v1/car-price-check"
    surepass_batch_limit: int = 25
    price_provider_url: str = ""
    price_provider_api_key: str = ""
    fuel_api_url: str = ""
    fuel_api_key: str = ""
    gemini_api_key: str = ""
    # Configurable exchange rate used to convert international car prices to INR
    usd_to_inr_rate: float = 84.5

    model_config = SettingsConfigDict(env_file=str(ENV_FILE_PATH), env_file_encoding="utf-8-sig", extra="ignore")

    @property
    def cors_origins_list(self) -> list[str]:
        """Split comma-separated CORS origins into a clean Python list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
