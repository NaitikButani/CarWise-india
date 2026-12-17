"""Purpose: Centralize validated application settings loaded from environment variables.
Libraries: pydantic-settings reads `.env` and environment values.
Data flow: process environment/.env -> Settings object -> API and database modules.
Customize: add typed settings here rather than reading environment variables throughout the app.
"""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed configuration; secrets are supplied outside source control."""
    app_name: str = "CarWise India API"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"
    frontend_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    mongodb_uri: str = ""
    mongodb_database: str = "carwise_india"
    mongodb_cars_collection: str = "cars"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        """Convert the comma-separated frontend origin setting into a clean list."""
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Cache settings so every module shares one consistent configuration."""
    return Settings()
