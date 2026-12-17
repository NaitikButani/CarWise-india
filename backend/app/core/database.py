"""Purpose: Own the MongoDB client lifecycle and provide the configured cars collection.
Libraries: PyMongo supplies the MongoClient and database collection interface.
Data flow: Settings.mongodb_uri -> MongoClient -> configured database -> cars collection.
Safety: this module only reads data in the current API; it never drops or clears collections.
Customize: collection/database names are controlled by environment settings.
"""
from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.errors import PyMongoError
from app.core.config import get_settings

_client: MongoClient | None = None


def get_client() -> MongoClient | None:
    """Create the client lazily so the API can start without configured database access."""
    global _client
    settings = get_settings()
    if not settings.mongodb_uri:
        return None
    if _client is None:
        _client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=3000)
    return _client


def get_cars_collection() -> Collection:
    """Return the cars collection or raise a clear error when not configured."""
    client = get_client()
    if client is None:
        raise RuntimeError("MongoDB is not configured. Set MONGODB_URI in backend/.env.")
    settings = get_settings()
    return client[settings.mongodb_database][settings.mongodb_cars_collection]


def check_database_connection() -> bool:
    """Ping MongoDB; return False for missing settings or connection failures."""
    client = get_client()
    if client is None:
        return False
    try:
        client.admin.command("ping")
        return True
    except PyMongoError:
        return False


def close_database_connection() -> None:
    """Close the shared MongoDB client during application shutdown."""
    global _client
    if _client is not None:
        _client.close()
        _client = None
