"""
PURPOSE: Central configuration for environment-specific settings.
ALGORITHM: Pydantic Settings reads environment variables/.env and validates values; lru_cache parses once.
"""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict
class Settings(BaseSettings):
 app_name: str = "CarWise India API"
 environment: str = "development"
 mongodb_uri: str = ""
 mongodb_database: str = "carwise_india_v2"
 cors_origins: str = "http://localhost:5173"
 model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
 @property
 def allowed_origins(self) -> list[str]:
  # Split comma-separated origins, trim spaces and discard empty values.
  return [value.strip() for value in self.cors_origins.split(",") if value.strip()]
@lru_cache
def get_settings() -> Settings:
 # Reuse one validated settings object for the process lifetime.
 return Settings()