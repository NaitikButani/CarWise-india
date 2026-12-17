"""
PURPOSE: Read-only car catalogue API.
ALGORITHM: Builds MongoDB filters from optional search/fuel values, sorts by price or featured rank,
and limits results. re.escape treats user search as literal text, not executable regex syntax.
"""
import re
from fastapi import APIRouter, HTTPException, Query
from pymongo.errors import PyMongoError
from app.core.database import get_database
router = APIRouter(prefix="/cars", tags=["cars"])
@router.get("")
def list_cars(search: str = Query(default="", max_length=80),
              fuel: str = Query(default="", max_length=20),
              sort: str = Query(default="featured", pattern="^(featured|low-high|high-low)$"),
              limit: int = Query(default=24, ge=1, le=100)) -> list[dict]:
 database = get_database()
 if database is None: raise HTTPException(status_code=503, detail="MongoDB is not configured yet.")
 filters: dict = {}
 if search.strip():
  term = re.escape(search.strip())
  filters["$or"] = [{"brand":{"$regex":term,"$options":"i"}},
                    {"model":{"$regex":term,"$options":"i"}},
                    {"bodyType":{"$regex":term,"$options":"i"}}]
 if fuel.strip() and fuel.lower() != "all":
  filters["fuel"] = {"$regex":f"^{re.escape(fuel.strip())}$","$options":"i"}
 order = [("price",1)] if sort == "low-high" else [("price",-1)] if sort == "high-low" else [("featuredRank",1),("brand",1),("model",1)]
 try:
  records = list(database["cars"].find(filters).sort(order).limit(limit))
 except PyMongoError as error:
  raise HTTPException(status_code=503, detail="Catalogue database is temporarily unavailable.") from error
 for record in records: record["_id"] = str(record["_id"])
 return records