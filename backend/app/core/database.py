"""
PURPOSE: Owns MongoDB client lifecycle and exposes the selected database.
ALGORITHM: MongoClient provides connection pooling and lazy connection establishment.
No URI means preview mode; importing the app does not fail or alter any database.
"""
from pymongo import MongoClient
from pymongo.database import Database
from app.core.config import get_settings
_client: MongoClient | None = None
def get_database() -> Database | None:
 global _client
 settings = get_settings()
 if not settings.mongodb_uri: return None
 if _client is None:
  _client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=3000)
 return _client[settings.mongodb_database]
def close_database() -> None:
 global _client
 if _client is not None:
  _client.close()
  _client = None