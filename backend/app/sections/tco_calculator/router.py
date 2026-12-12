"""
SECTION 5 ROUTER: 10-YEAR TOTAL COST OF OWNERSHIP (TCO) API
Exposes POST /api/tco to calculate 10-year ownership costs for a specific car ID
or custom user parameters.
"""

from fastapi import APIRouter, HTTPException
from app.shared.db import car_repo
from app.shared.models import TCOBreakdown, TCORequest
from app.sections.tco_calculator.algorithm import calculate_tco

router = APIRouter(prefix="/api", tags=["5. 10-Year TCO Calculator"])


@router.post("/tco", response_model=TCOBreakdown)
def compute_ten_year_tco(payload: TCORequest) -> TCOBreakdown:
    """
    Look up the selected car in MongoDB (if car_id is provided) and run the
    10-year TCO financial breakdown algorithm.
    """
    selected_car = None
    if payload.car_id:
        selected_car = car_repo.get_car_by_id(payload.car_id)
        if selected_car is None:
            raise HTTPException(status_code=404, detail=f"Car '{payload.car_id}' not found.")
    return calculate_tco(payload, selected_car)
