"""Purpose: Provide read-only search and filtering for the Indian car catalogue.
Libraries: FastAPI validates query parameters; PyMongo executes the filtered query.
Algorithm: build a case-insensitive search across make/model/variant, apply exact fuel
filtering, sort only by approved fields, and cap result count to protect the database.
Data flow: React query -> validated params -> Mongo filter/sort -> JSON-safe documents.
Customize: update SEARCH_FIELDS and SORT_FIELDS to match the finalized catalogue schema.
"""
from typing import Any
import re
from fastapi import APIRouter, HTTPException, Query
from pymongo.errors import PyMongoError
from app.core.database import get_cars_collection

router = APIRouter(prefix="/cars", tags=["Cars"])
SEARCH_FIELDS = ("make", "brand", "model", "variant")
SORT_FIELDS = {"price_asc": ("price", 1), "price_desc": ("price", -1), "name_asc": ("model", 1)}


def build_catalogue_filter(search: str | None, fuel: str | None) -> dict[str, Any]:
    """Build a Mongo filter; escape user text so search is literal, not regex syntax."""
    clauses: list[dict[str, Any]] = []
    if search and search.strip():
        pattern = re.escape(search.strip())
        clauses.append({"$or": [{field: {"$regex": pattern, "$options": "i"}} for field in SEARCH_FIELDS]})
    if fuel and fuel.strip():
        clauses.append({"fuel": {"$regex": f"^{re.escape(fuel.strip())}$", "$options": "i"}})
    if not clauses:
        return {}
    return clauses[0] if len(clauses) == 1 else {"$and": clauses}


@router.get("")
def list_cars(
    search: str | None = Query(default=None, max_length=80),
    fuel: str | None = Query(default=None, max_length=30),
    sort: str = Query(default="name_asc"),
    limit: int = Query(default=24, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """Return a page of matching cars and the total number of matches."""
    if sort not in SORT_FIELDS:
        raise HTTPException(status_code=400, detail="Unsupported sort option.")
    try:
        collection = get_cars_collection()
        query = build_catalogue_filter(search, fuel)
        total = collection.count_documents(query)
        sort_field, sort_direction = SORT_FIELDS[sort]
        documents = list(collection.find(query).sort(sort_field, sort_direction).skip(skip).limit(limit))
        for document in documents:
            document["_id"] = str(document.get("_id", ""))
        return {"items": documents, "total": total, "limit": limit, "skip": skip}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Unable to read the car catalogue.") from exc
