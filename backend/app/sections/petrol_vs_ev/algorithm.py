"""
SECTION 6 ALGORITHM: PETROL VS EV RUNNING COST COMPARISON
Process summary:
1. Resolve Petrol and EV vehicle specs (either from selected MongoDB cars or
   user-customized sliders).
2. Calculate exact per-km energy cost:
   - Petrol ₹/km = petrol_price_inr / petrol_mileage_kmpl
   - EV ₹/km     = (ev_battery_kwh * electricity_rate_inr) / ev_range_km
3. Project Monthly (30 days), Yearly (365 days), and 10-Year energy costs.
4. Calculate 10-year gross fuel savings, subtract the EV upfront price premium,
   and compute how many years it takes for the EV to break even.
"""

from typing import Optional
from app.shared.models import Car, PetrolVsEVRequest, PetrolVsEVResponse


def calculate_petrol_vs_ev(
    req: PetrolVsEVRequest,
    petrol_car: Optional[Car] = None,
    ev_car: Optional[Car] = None,
) -> PetrolVsEVResponse:
    """Compare Petrol vs EV monthly, yearly, and 10-year running costs + breakeven."""
    # Step 1: Load specs from selected DB cars if provided, otherwise use manual request fields
    petrol_mileage = petrol_car.specs.mileage_numeric if petrol_car else req.petrol_mileage_kmpl
    petrol_on_road = petrol_car.on_road_estimate_inr if petrol_car else req.petrol_on_road_inr

    ev_range = ev_car.specs.mileage_numeric if ev_car else req.ev_range_km
    ev_battery = (ev_car.specs.battery_kwh or req.ev_battery_kwh) if ev_car else req.ev_battery_kwh
    ev_on_road = ev_car.on_road_estimate_inr if ev_car else req.ev_on_road_inr

    # Step 2: Cost per kilometer
    petrol_per_km = req.petrol_price_inr / max(petrol_mileage, 1.0)
    ev_per_km = (ev_battery * req.electricity_rate_inr) / max(ev_range, 1.0)

    # Step 3: Monthly, yearly, and 10-year running costs from daily km
    monthly_km = req.daily_running_km * 30.0
    annual_km = req.daily_running_km * 365.0

    petrol_monthly = petrol_per_km * monthly_km
    ev_monthly = ev_per_km * monthly_km

    petrol_yearly = petrol_per_km * annual_km
    ev_yearly = ev_per_km * annual_km

    petrol_10yr = petrol_yearly * 10.0
    ev_10yr = ev_yearly * 10.0

    # Step 4: 10-year savings & breakeven calculation
    ten_yr_running_savings = petrol_10yr - ev_10yr
    upfront_diff = ev_on_road - petrol_on_road
    net_10yr_savings = ten_yr_running_savings - upfront_diff

    annual_savings = petrol_yearly - ev_yearly
    breakeven_years: Optional[float] = None
    if upfront_diff <= 0:
        breakeven_years = 0.0
    elif annual_savings > 0:
        breakeven_years = round(upfront_diff / annual_savings, 1)

    return PetrolVsEVResponse(
        daily_running_km=req.daily_running_km,
        annual_km=round(annual_km, 0),
        petrol_cost_per_km_inr=round(petrol_per_km, 2),
        ev_cost_per_km_inr=round(ev_per_km, 2),
        petrol_monthly_cost_inr=int(round(petrol_monthly)),
        ev_monthly_cost_inr=int(round(ev_monthly)),
        petrol_yearly_cost_inr=int(round(petrol_yearly)),
        ev_yearly_cost_inr=int(round(ev_yearly)),
        petrol_10yr_fuel_cost_inr=int(round(petrol_10yr)),
        ev_10yr_electricity_cost_inr=int(round(ev_10yr)),
        ten_year_running_savings_inr=int(round(ten_yr_running_savings)),
        upfront_price_diff_inr=int(round(upfront_diff)),
        net_10yr_savings_after_price_diff_inr=int(round(net_10yr_savings)),
        breakeven_years=breakeven_years,
    )
