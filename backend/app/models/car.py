"""Purpose: Define the stable public shape of a car returned by the catalogue API.
Libraries: Pydantic validates and serializes API response data.
Data flow: MongoDB document -> normalized dictionary -> CarResponse.
Customize: extend this model when the agreed catalogue data model grows.
"""
from typing import Any
from pydantic import BaseModel, ConfigDict, Field


class CarResponse(BaseModel):
    """Flexible first-version response model while the catalogue schema is finalized."""
    model_config = ConfigDict(extra="allow")
    id: str = Field(alias="_id")

    @classmethod
    def from_document(cls, document: dict[str, Any]) -> "CarResponse":
        """Map Mongo's ObjectId key into a JSON-safe string identifier."""
        normalized = dict(document)
        mongo_id = normalized.pop("_id", None)
        normalized["_id"] = str(mongo_id) if mongo_id is not None else ""
        return cls.model_validate(normalized)
