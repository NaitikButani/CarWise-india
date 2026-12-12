"""
SECTION 3 ALGORITHM: SIDE-BY-SIDE COMPARISON & 5/10-YEAR TCO HIGHLIGHTS
Process summary:
1. Receive 2 to 4 selected cars from MongoDB.
2. Calculate both 5-year and 10-year Total Cost of Ownership for every car using
   the user's annual km, fuel prices, and EV home/public charging split.
3. Highlight winning values across pricing, efficiency, performance, safety,
   reliability, and 5-yr / 10-yr ownership costs.
"""

from app.shared.models import Car, CompareRequest, CompareResponse, TCOBreakdown, TCORequest
from app.sections.tco_calculator.algorithm import calculate_tco


def build_comparison(cars: list[Car], req: CompareRequest) -> CompareResponse:
    """Build side-by-side comparison matrix with 5-yr & 10-yr TCO and winner highlights."""
    tco_by_id: dict[str, TCOBreakdown] = {
        car.id: calculate_tco(
            TCORequest(
                car_id=car.id,
                annual_km=req.annual_km,
                petrol_price_inr=req.petrol_price_inr,
                diesel_price_inr=req.diesel_price_inr,
                cng_price_inr=req.cng_price_inr,
                electricity_rate_inr=req.electricity_rate_inr,
                ev_home_charge_percent=req.ev_home_charge_percent,
                ev_public_tariff_inr=req.ev_public_tariff_inr,
            ),
            car=car,
        )
        for car in cars
    }

    best_highlights: dict[str, str] = {
        "ex_showroom_inr": min(cars, key=lambda c: c.ex_showroom_inr).id,
        "on_road_estimate_inr": min(cars, key=lambda c: c.on_road_estimate_inr).id,
        "mileage_numeric": max(cars, key=lambda c: c.specs.mileage_numeric).id,
        "power_bhp": max(cars, key=lambda c: c.specs.power_bhp).id,
        "torque_nm": max(cars, key=lambda c: c.specs.torque_nm).id,
        "safety": max(cars, key=lambda c: (c.specs.ncap_rating, c.scores.safety)).id,
        "features": max(cars, key=lambda c: c.scores.features).id,
        "reliability": max(cars, key=lambda c: c.scores.reliability).id,
        "boot_space_litres": max(cars, key=lambda c: c.specs.boot_space_litres).id,
        "ground_clearance_mm": max(cars, key=lambda c: c.specs.ground_clearance_mm).id,
        "tco_5yr_net_inr": min(cars, key=lambda c: tco_by_id[c.id].final_net_cost_5yr_inr).id,
        "tco_10yr_net_inr": min(cars, key=lambda c: tco_by_id[c.id].final_net_cost_10yr_inr).id,
    }

    return CompareResponse(
        cars=cars,
        tco_by_id=tco_by_id,
        best_highlights=best_highlights,
    )
