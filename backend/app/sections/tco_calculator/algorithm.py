"""
SECTION 5 ALGORITHM: 5-YEAR & 10-YEAR TOTAL COST OF OWNERSHIP + LOAN EMI ENGINE
Process summary:
1. Resolve car defaults (on-road price, ex-showroom, fuel type, mileage/EV range,
   annual insurance, annual maintenance, 5-yr & 10-yr resale retention).
2. Calculate Capital Cost:
   - Down payment, Loan principal, Monthly EMI, Total loan interest, Total loan paid.
   - Capital Cost = On-Road Price + Total Loan Interest.
3. Calculate Running Cost over 5 Years and 10 Years:
   - Uses `annual_km` (default 12,000 km/yr or `daily_running_km * 365`).
   - Petrol/Diesel/CNG/Hybrid cars use their rated mileage figure (`km/l` or `km/kg`).
   - EVs blend Home vs Public charging tariffs (`ev_home_charge_percent`).
   - Insurance scales mildly for IDV depreciation & NCB (~0.85 over 5 yrs, ~0.82 over 10 yrs).
4. Deduct estimated 5-year and 10-year resale values to compute Final Net TCO.
"""

from typing import Optional
from app.shared.models import Car, TCOBreakdown, TCORequest


def calculate_monthly_emi(principal: float, annual_rate_percent: float, tenure_years: int) -> float:
    """Standard reducing-balance EMI: P * r * (1+r)^n / ((1+r)^n - 1)."""
    if principal <= 0:
        return 0.0
    total_months = tenure_years * 12
    if annual_rate_percent <= 0:
        return principal / total_months
    monthly_rate = annual_rate_percent / (12.0 * 100.0)
    factor = (1.0 + monthly_rate) ** total_months
    return principal * monthly_rate * factor / (factor - 1.0)


def calculate_tco(req: TCORequest, car: Optional[Car] = None) -> TCOBreakdown:
    """Compute EMI, Capital Cost, 5-Year & 10-Year Running Costs, and Net TCO."""
    car_name = f"{car.brand} {car.model} ({car.variant})" if car else "Custom Car"
    on_road = req.on_road_price_inr or (car.on_road_estimate_inr if car else 1000000)
    ex_showroom = req.ex_showroom_price_inr or (
        car.ex_showroom_inr if car else int(round(on_road * 0.87))
    )
    fuel_type = car.fuel_type if (car and req.car_id) else req.fuel_type
    mileage = req.mileage_numeric or (car.specs.mileage_numeric if car else 18.0)
    battery_kwh = req.battery_kwh or (car.specs.battery_kwh if car else 30.0)
    annual_insurance = (
        req.annual_insurance_inr
        if req.annual_insurance_inr is not None
        else (car.annual_insurance_inr if car else 22000)
    )
    annual_maintenance = (
        req.annual_maintenance_inr
        if req.annual_maintenance_inr is not None
        else (car.annual_maintenance_inr if car else 8000)
    )
    resale_5yr_pct = (
        req.resale_5yr_percent
        if req.resale_5yr_percent is not None
        else (car.resale_5yr_percent if car else 52.0)
    )
    resale_10yr_pct = (
        req.resale_10yr_percent
        if req.resale_10yr_percent is not None
        else (car.resale_10yr_percent if car else 33.0)
    )

    # Step 1: Loan & Capital Cost math
    down_payment = on_road * (req.down_payment_percent / 100.0)
    loan_principal = max(on_road - down_payment, 0.0)
    monthly_emi = calculate_monthly_emi(loan_principal, req.loan_interest_rate, req.loan_tenure_years)
    total_months = req.loan_tenure_years * 12
    total_loan_interest = max((monthly_emi * total_months) - loan_principal, 0.0)
    total_loan_amount_paid = down_payment + loan_principal + total_loan_interest
    capital_cost = on_road + total_loan_interest

    # Step 2: Annual & multi-year distance
    annual_km = req.annual_km if req.annual_km is not None else (req.daily_running_km * 365.0)

    # Step 3: Annual energy cost (EV uses Home vs Public charging split; Hybrids use hybrid mileage)
    if fuel_type == "EV":
        home_ratio = req.ev_home_charge_percent / 100.0
        blended_tariff = (home_ratio * req.electricity_rate_inr) + (
            (1.0 - home_ratio) * req.ev_public_tariff_inr
        )
        kwh_per_year = (annual_km / max(mileage, 1.0)) * (battery_kwh or 30.0)
        annual_energy_cost = kwh_per_year * blended_tariff
        energy_note = (
            f"EV charging split: {int(req.ev_home_charge_percent)}% home (₹{req.electricity_rate_inr}/kWh) "
            f"& {int(100 - req.ev_home_charge_percent)}% public (₹{req.ev_public_tariff_inr}/kWh). "
            "Assumes battery covered by 8-yr warranty."
        )
    else:
        fuel_unit_price = {
            "Petrol": req.petrol_price_inr,
            "Hybrid": req.petrol_price_inr,
            "Strong Hybrid": req.petrol_price_inr,
            "Mild Hybrid": req.petrol_price_inr,
            "Plug-in Hybrid": req.petrol_price_inr,
            "Diesel": req.diesel_price_inr,
            "CNG": req.cng_price_inr,
        }.get(fuel_type, req.petrol_price_inr)
        annual_energy_cost = (annual_km / max(mileage, 1.0)) * fuel_unit_price
        energy_note = (
            f"Uses {fuel_type} efficiency ({mileage} {car.specs.efficiency_unit if car else 'km/l'}) "
            f"at ₹{fuel_unit_price}/unit."
        )

    # Step 4: 5-Year Running Cost & Net Ownership Cost
    five_yr_energy = annual_energy_cost * 5.0
    five_yr_insurance = annual_insurance * 5.0 * 0.85
    five_yr_maintenance = annual_maintenance * 5.0 * 0.9
    five_yr_running = five_yr_energy + five_yr_insurance + five_yr_maintenance
    five_yr_resale = ex_showroom * (resale_5yr_pct / 100.0)
    # Note: Over 5 years (when tenure <= 5), all loan interest has been paid
    five_yr_net = max(capital_cost + five_yr_running - five_yr_resale, 0.0)

    # Step 5: 10-Year Running Cost & Net Ownership Cost
    ten_yr_energy = annual_energy_cost * 10.0
    ten_yr_insurance = annual_insurance * 10.0 * 0.82
    ten_yr_maintenance = annual_maintenance * 10.0
    ten_yr_running = ten_yr_energy + ten_yr_insurance + ten_yr_maintenance
    gross_10yr = capital_cost + ten_yr_running
    ten_yr_resale = ex_showroom * (resale_10yr_pct / 100.0)
    final_net_10yr = max(gross_10yr - ten_yr_resale, 0.0)
    cost_per_km = round(final_net_10yr / max(annual_km * 10.0, 1.0), 2)

    assumptions_note = (
        f"Assumes {int(round(annual_km)):,} km/yr, {req.down_payment_percent}% down payment, "
        f"{req.loan_interest_rate}% interest for {req.loan_tenure_years} yrs, and estimated "
        f"{resale_5yr_pct:.0f}% (5-yr) / {resale_10yr_pct:.0f}% (10-yr) resale retention. {energy_note}"
    )

    return TCOBreakdown(
        car_name=car_name,
        annual_km_used=int(round(annual_km)),
        on_road_price_inr=int(round(on_road)),
        down_payment_inr=int(round(down_payment)),
        loan_principal_inr=int(round(loan_principal)),
        monthly_emi_inr=int(round(monthly_emi)),
        total_loan_interest_inr=int(round(total_loan_interest)),
        total_loan_amount_paid_inr=int(round(total_loan_amount_paid)),
        capital_cost_inr=int(round(capital_cost)),
        five_year_energy_cost_inr=int(round(five_yr_energy)),
        five_year_insurance_inr=int(round(five_yr_insurance)),
        five_year_maintenance_inr=int(round(five_yr_maintenance)),
        five_year_running_cost_inr=int(round(five_yr_running)),
        five_year_resale_value_inr=int(round(five_yr_resale)),
        final_net_cost_5yr_inr=int(round(five_yr_net)),
        ten_year_energy_cost_inr=int(round(ten_yr_energy)),
        ten_year_insurance_inr=int(round(ten_yr_insurance)),
        ten_year_maintenance_inr=int(round(ten_yr_maintenance)),
        ten_year_running_cost_inr=int(round(ten_yr_running)),
        gross_10yr_outflow_inr=int(round(gross_10yr)),
        estimated_resale_value_inr=int(round(ten_yr_resale)),
        final_net_cost_10yr_inr=int(round(final_net_10yr)),
        cost_per_km_inr=cost_per_km,
        assumptions_note=assumptions_note,
    )
