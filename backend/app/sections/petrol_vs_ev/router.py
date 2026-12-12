"""
SECTION 6 ROUTER: PETROL VS EV RUNNING COST COMPARISON API
Exposes POST /api/petrol-vs-ev to calculate monthly, yearly, and 10-year EV savings.
"""

from fastapi import APIRouter, HTTPException
from app.shared.db import car_repo
from app.shared.models import PetrolVsEVRequest, PetrolVsEVResponse
from app.sections.petrol_vs_ev.algorithm import calculate_petrol_vs_ev

router = APIRouter(prefix="/api", tags=["6. Petrol vs EV Comparison"])


@router.post("/petrol-vs-ev", response_model=PetrolVsEVResponse)
def compare_petrol_vs_ev(payload: PetrolVsEVRequest) -> PetrolVsEVResponse:
    """Compare Petrol vs EV running costs using optional MongoDB cars or custom inputs."""
    petrol_car = None
    ev_car = None

    if payload.petrol_car_id:
        petrol_car = car_repo.get_car_by_id(payload.petrol_car_id)
        if petrol_car is None:
            raise HTTPException(status_code=404, detail=f"Petrol car '{payload.petrol_car_id}' not found.")

    if payload.ev_car_id:
        ev_car = car_repo.get_car_by_id(payload.ev_car_id)
        if ev_car is None:
            raise HTTPException(status_code=404, detail=f"EV car '{payload.ev_car_id}' not found.")

    return calculate_petrol_vs_ev(payload, petrol_car=petrol_car, ev_car=ev_car)
