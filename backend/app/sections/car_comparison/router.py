"""
SECTION 3 ROUTER: SIDE-BY-SIDE CAR COMPARISON API
Exposes POST /api/compare to compare 2-4 cars with grouped specs, highlights,
and 5-year / 10-year ownership cost projections.
"""

from fastapi import APIRouter, HTTPException
from app.shared.db import car_repo
from app.shared.models import CompareRequest, CompareResponse
from app.sections.car_comparison.algorithm import build_comparison

router = APIRouter(prefix="/api", tags=["3. Side-by-Side Comparison"])


@router.post("/compare", response_model=CompareResponse)
def compare_cars(payload: CompareRequest) -> CompareResponse:
    """Fetch 2-4 cars from MongoDB and compute grouped comparison highlights + 5/10-yr TCO."""
    unique_ids = list(dict.fromkeys(payload.car_ids))
    if len(unique_ids) < 2 or len(unique_ids) > 4:
        raise HTTPException(status_code=400, detail="Please select between 2 and 4 distinct cars to compare.")

    cars = car_repo.get_cars_by_ids(unique_ids)
    if len(cars) != len(unique_ids):
        found = {c.id for c in cars}
        missing = [cid for cid in unique_ids if cid not in found]
        raise HTTPException(status_code=404, detail=f"Cars not found: {', '.join(missing)}")

    return build_comparison(cars, payload)
