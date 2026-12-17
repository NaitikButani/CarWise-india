"""
SHARED DATA MODELS (Pydantic v2)
Defines the Car document schema (supporting Indian + Global converted models,
7 fuel types, and 8 grouped detailed specification sections where unknown values
remain None and render as 'N/A'), plus API request/response contracts.
"""

from typing import Literal, Optional
from pydantic import BaseModel, Field


FuelType = Literal[
    "Petrol",
    "Diesel",
    "CNG",
    "EV",
    "Strong Hybrid",
    "Mild Hybrid",
    "Plug-in Hybrid",
    "Hybrid",
    "Multi / TBA",
]
BodyType = Literal["Hatchback", "Sedan", "Compact SUV", "SUV", "MPV", "Coupe", "Crossover", "Pickup", "Convertible"]
TransmissionCategory = Literal["Manual", "AMT", "AT", "CVT", "DCT", "e-CVT", "Single-Speed EV", "TBA"]
CatalogStatus = Literal["available", "new_model", "upcoming", "on_sale"]
ColourFinish = Literal["solid", "metallic", "pearl", "matte", "satin", "special"]


class OfficialSource(BaseModel):
    """Source citation linked to a model or upcoming launch (OEM site or workbook source S1..S14)."""
    source_id: str = ""
    source_name: str = ""
    url: str = ""
    notes: str = ""


class UpcomingLaunchRecord(BaseModel):
    """Upcoming / watchlist entry separating confirmed maker timelines from reported estimates."""
    launch_id: str
    brand_id: Optional[int] = None
    brand: str
    model_name: str
    segment: str = ""
    body_type: BodyType = "SUV"
    expected_timing: str = ""
    confirmation_level: str = ""
    confirmed: bool = False
    publication_badge: str = "Expected / Reported"
    evidence: str = ""
    source_url: str = ""
    linked_car_id: Optional[str] = None
    announced_price_inr: Optional[int] = None


class VerificationLogRecord(BaseModel):
    """Audit log entry matching the `data_verification_logs` table of the architecture flowchart."""
    log_id: str
    brand: str
    model: str
    model_id: str
    verification_status: str = ""
    last_checked: str = ""
    discovery_source: str = ""
    price_status: str = "verified"
    notes: str = ""


class CityOnRoadPriceRow(BaseModel):
    """Breakdown of estimated ex-showroom, RTO tax, insurance & total on-road price for one city."""
    city: str
    rto_multiplier: float
    rto_percent: float
    ex_showroom_inr: Optional[int] = None
    rto_road_tax_inr: Optional[int] = None
    insurance_inr: Optional[int] = None
    total_on_road_inr: Optional[int] = None
    price_status: str = "verified"


PhotoCategory = Literal["exterior", "interior", "showroom", "dealership", "details"]


class GalleryPhoto(BaseModel):
    """Single gallery photo attached to a car model (exterior, interior, showroom walkaround, or dealership)."""
    image_id: str
    image_url: str
    category: PhotoCategory = "exterior"
    title: str = ""
    source: str = "wikimedia"
    verified: bool = True


class ShowroomImageRecord(BaseModel):
    """
    MongoDB `car_showroom_images` document schema:
    Caches YouTube Data API v3 walkaround thumbnails, Google Places dealership photos,
    and Wikimedia exterior/interior photos per car model with admin moderation flags.
    """
    image_id: str
    brand: str
    model: str
    model_id: str
    category: PhotoCategory = "showroom"
    title: str = ""
    image_url: str
    source: str = "youtube_walkaround"
    verified: bool = True
    deleted: bool = False


class CarColour(BaseModel):
    """Paint option attached to a model and linked to specific variant IDs."""
    colour_id: str
    name: str
    hex: str
    finish: ColourFinish = "metallic"
    dual_tone: bool = False
    roof_colour_name: Optional[str] = None
    roof_hex: Optional[str] = None
    extra_cost_inr: Optional[int] = 0
    special_program: Optional[str] = None
    available_in_variants: list[str] = Field(default_factory=list)


class DimensionsSpecs(BaseModel):
    length_mm: Optional[int] = None
    width_mm: Optional[int] = None
    height_mm: Optional[int] = None
    wheelbase_mm: Optional[int] = None
    ground_clearance_mm: Optional[int] = None
    boot_space_litres: Optional[int] = None
    fuel_tank_or_battery: Optional[str] = None


class PerformanceSpecs(BaseModel):
    engine: Optional[str] = None
    displacement_cc: Optional[int] = None
    power_bhp: Optional[float] = None
    torque_nm: Optional[float] = None
    transmission: Optional[str] = None
    transmission_type: Optional[str] = None
    zero_to_100_sec: Optional[float] = None
    top_speed_kmph: Optional[int] = None


class EfficiencySpecs(BaseModel):
    claimed_mileage: Optional[str] = None
    real_world_mileage: Optional[str] = None
    ev_range_claimed_km: Optional[int] = None
    ev_range_real_world_km: Optional[int] = None
    charging_time_ac: Optional[str] = None
    charging_time_dc: Optional[str] = None


class ComfortSpecs(BaseModel):
    ventilated_seats: Optional[str] = None
    heated_seats: Optional[str] = None
    seat_material: Optional[str] = None
    power_adjustable_seats: Optional[str] = None
    sunroof_type: Optional[str] = None
    climate_control_zones: Optional[str] = None
    rear_ac_vents: Optional[str] = None


class InfotainmentSpecs(BaseModel):
    screen_size: Optional[str] = None
    android_auto_apple_carplay: Optional[str] = None
    speaker_count: Optional[int] = None
    audio_brand: Optional[str] = None
    subwoofer: Optional[str] = None
    amplifier: Optional[str] = None


class WheelsSpecs(BaseModel):
    tyre_size: Optional[str] = None
    wheel_type: Optional[str] = None
    spare_wheel_type: Optional[str] = None


class SafetySpecs(BaseModel):
    airbags: Optional[int] = None
    ncap_rating: Optional[float] = None
    ncap_body: Optional[str] = None
    adas_features: Optional[str] = None
    abs_ebd: Optional[str] = None
    esc: Optional[str] = None
    camera_360: Optional[str] = None


class WarrantySpecs(BaseModel):
    warranty: Optional[str] = None
    battery_warranty: Optional[str] = None
    service_interval: Optional[str] = None


class DetailedSpecs(BaseModel):
    """All 8 grouped spec sections for Side-by-Side Comparison & Car Details."""
    dimensions: DimensionsSpecs = Field(default_factory=DimensionsSpecs)
    performance: PerformanceSpecs = Field(default_factory=PerformanceSpecs)
    efficiency: EfficiencySpecs = Field(default_factory=EfficiencySpecs)
    comfort: ComfortSpecs = Field(default_factory=ComfortSpecs)
    infotainment: InfotainmentSpecs = Field(default_factory=InfotainmentSpecs)
    wheels: WheelsSpecs = Field(default_factory=WheelsSpecs)
    safety: SafetySpecs = Field(default_factory=SafetySpecs)
    warranty: WarrantySpecs = Field(default_factory=WarrantySpecs)


class CarSpecs(BaseModel):
    """Core summary technical specs used across car cards, details, and comparisons."""
    engine: str
    power_bhp: float
    torque_nm: float
    transmission: str
    transmission_type: str = "Manual"
    mileage_display: str
    mileage_numeric: float  # km/l, km/kg, or km/charge
    efficiency_unit: Literal["km/l", "km/kg", "km/charge"]
    battery_kwh: Optional[float] = None
    boot_space_litres: int
    ground_clearance_mm: int
    airbags: int
    ncap_rating: float = Field(ge=0, le=5)
    ncap_body: str = "GNCAP / BNCAP"


class CarScores(BaseModel):
    safety: float = Field(ge=0, le=10)
    features: float = Field(ge=0, le=10)
    space: float = Field(ge=0, le=10)
    reliability: float = Field(ge=0, le=10)


class Car(BaseModel):
    """Complete car variant document stored in MongoDB / brand JSON catalog."""
    id: str
    brand_id: Optional[int] = None
    model_id: Optional[str] = None
    brand: str
    model: str
    variant: str
    body_type: BodyType
    fuel_type: FuelType
    seating: int = 5
    sold_in_india: bool = True
    international_price_usd: Optional[int] = None
    price_label: str = "Ex-Showroom (India)"
    ex_showroom_inr: int
    on_road_estimate_inr: int
    annual_insurance_inr: int
    annual_maintenance_inr: int
    resale_5yr_percent: float = 52.0
    resale_10yr_percent: float = 32.0
    specs: CarSpecs
    detailed_specs: DetailedSpecs = Field(default_factory=DetailedSpecs)
    scores: CarScores
    features_list: list[str] = Field(default_factory=list)
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    colours: list[CarColour] = Field(default_factory=list)
    available_colours: list[CarColour] = Field(default_factory=list)
    has_matte: bool = False
    has_dual_tone: bool = False
    colour_families: list[str] = Field(default_factory=list)
    source_url: Optional[str] = None
    image_url: Optional[str] = None
    gallery: list[GalleryPhoto] = Field(default_factory=list)
    summary: str = ""
    catalog_status: CatalogStatus = "available"
    launch_note: Optional[str] = None
    wikipedia_title: Optional[str] = None
    photo_source: str = "brand_json"
    # Automatic Price Update & 30-Day Change Tracking Metadata
    price_min_inr: Optional[int] = None
    price_max_inr: Optional[int] = None
    price_updated_at: Optional[str] = None
    price_source: Optional[str] = None
    recent_price_change_inr: Optional[int] = None
    recent_price_change_percent: Optional[float] = None
    # Exact Flowchart Fields: model_year, availability_status, launch_date, official_sources, verification
    model_year: int = 2026
    availability_status: str = "Listed as on sale / retail offering — verify live"
    launch_date: str = "On Sale (2026)"
    price_status: str = "verified"
    official_sources: list[OfficialSource] = Field(default_factory=list)
    verification_status: str = "Verified catalog entry"
    last_checked: str = "2026-12-17"
    verification_notes: str = ""


# --- Section 5: 5-Year & 10-Year TCO + Loan EMI Calculator ---
class TCORequest(BaseModel):
    car_id: Optional[str] = None
    on_road_price_inr: Optional[int] = Field(default=None, gt=0)
    ex_showroom_price_inr: Optional[int] = Field(default=None, gt=0)
    fuel_type: FuelType = "Petrol"
    mileage_numeric: Optional[float] = Field(default=None, gt=0)
    battery_kwh: Optional[float] = Field(default=None, gt=0)
    annual_insurance_inr: Optional[int] = Field(default=None, ge=0)
    annual_maintenance_inr: Optional[int] = Field(default=None, ge=0)
    resale_5yr_percent: Optional[float] = Field(default=None, ge=10, le=85)
    resale_10yr_percent: Optional[float] = Field(default=None, ge=5, le=70)
    down_payment_percent: float = Field(default=20.0, ge=0, le=100)
    loan_interest_rate: float = Field(default=9.0, ge=0, le=25)
    loan_tenure_years: int = Field(default=5, ge=1, le=8)
    # Supports either annual_km directly or daily_running_km (default 12,000 km/yr ~ 33 km/day)
    annual_km: Optional[float] = Field(default=None, ge=500, le=100000)
    daily_running_km: float = Field(default=33.0, ge=1, le=300)
    petrol_price_inr: float = Field(default=105.0, ge=50, le=200)
    diesel_price_inr: float = Field(default=92.0, ge=50, le=200)
    cng_price_inr: float = Field(default=80.0, ge=40, le=150)
    electricity_rate_inr: float = Field(default=8.0, ge=1, le=30)
    ev_home_charge_percent: float = Field(default=80.0, ge=0, le=100)
    ev_public_tariff_inr: float = Field(default=18.0, ge=1, le=40)


class TCOBreakdown(BaseModel):
    car_name: str
    annual_km_used: int
    on_road_price_inr: int
    down_payment_inr: int
    loan_principal_inr: int
    monthly_emi_inr: int
    total_loan_interest_inr: int
    total_loan_amount_paid_inr: int
    capital_cost_inr: int
    # 5-Year projections
    five_year_energy_cost_inr: int
    five_year_insurance_inr: int
    five_year_maintenance_inr: int
    five_year_running_cost_inr: int
    five_year_resale_value_inr: int
    final_net_cost_5yr_inr: int
    # 10-Year projections
    ten_year_energy_cost_inr: int
    ten_year_insurance_inr: int
    ten_year_maintenance_inr: int
    ten_year_running_cost_inr: int
    gross_10yr_outflow_inr: int
    estimated_resale_value_inr: int
    final_net_cost_10yr_inr: int
    cost_per_km_inr: float
    assumptions_note: str


# --- Section 3: Side-by-Side Comparison ---
class CompareRequest(BaseModel):
    car_ids: list[str] = Field(min_length=2, max_length=4)
    annual_km: float = Field(default=12000.0, ge=1000, le=80000)
    petrol_price_inr: float = Field(default=105.0, ge=50, le=200)
    diesel_price_inr: float = Field(default=92.0, ge=50, le=200)
    cng_price_inr: float = Field(default=80.0, ge=40, le=150)
    electricity_rate_inr: float = Field(default=8.0, ge=1, le=30)
    ev_home_charge_percent: float = Field(default=80.0, ge=0, le=100)
    ev_public_tariff_inr: float = Field(default=18.0, ge=1, le=40)


class CompareResponse(BaseModel):
    cars: list[Car]
    tco_by_id: dict[str, TCOBreakdown]
    best_highlights: dict[str, str]


# --- Section 6: Petrol vs EV Running Cost Comparison ---
class PetrolVsEVRequest(BaseModel):
    daily_running_km: float = Field(default=40.0, ge=5, le=300)
    petrol_car_id: Optional[str] = None
    ev_car_id: Optional[str] = None
    petrol_mileage_kmpl: float = Field(default=18.5, ge=5, le=40)
    petrol_price_inr: float = Field(default=105.0, ge=50, le=200)
    ev_range_km: float = Field(default=320.0, ge=100, le=700)
    ev_battery_kwh: float = Field(default=30.0, ge=10, le=120)
    electricity_rate_inr: float = Field(default=8.0, ge=1, le=25)
    petrol_on_road_inr: int = Field(default=1050000, ge=300000)
    ev_on_road_inr: int = Field(default=1280000, ge=300000)


class PetrolVsEVResponse(BaseModel):
    daily_running_km: float
    annual_km: float
    petrol_cost_per_km_inr: float
    ev_cost_per_km_inr: float
    petrol_monthly_cost_inr: int
    ev_monthly_cost_inr: int
    petrol_yearly_cost_inr: int
    ev_yearly_cost_inr: int
    petrol_10yr_fuel_cost_inr: int
    ev_10yr_electricity_cost_inr: int
    ten_year_running_savings_inr: int
    upfront_price_diff_inr: int
    net_10yr_savings_after_price_diff_inr: int
    breakeven_years: Optional[float]


# --- Section 9: Admin Settings & Car Management ---
class AdminSettingsPayload(BaseModel):
    usd_to_inr_rate: float = Field(default=84.5, ge=50.0, le=150.0)


# --- Section 12 & 13: Automatic Price Updates, History, Safety Review & City Fuel Prices ---
class IncomingPriceRecord(BaseModel):
    """Standardized output contract returned by every swappable Price Provider adapter."""
    variant_id: Optional[str] = None
    brand: str = ""
    model: str = ""
    variant_name: str = ""
    ex_showroom_price_inr: Optional[float] = None
    city: Optional[str] = None
    fetched_at: str
    source: str = "manual"


class PriceHistoryRecord(BaseModel):
    """Immutable audit record of every applied price change (never overwritten)."""
    history_id: str
    variant_id: str
    model_id: Optional[str] = None
    brand: str
    model: str
    variant_name: str
    old_price: int
    new_price: int
    change_amount: int
    change_percent: float
    changed_at: str
    source: str


class PriceReviewItem(BaseModel):
    """Flagged price (>15% variance or invalid/non-positive value) held for Admin review."""
    review_id: str
    run_id: str
    variant_id: str
    model_id: Optional[str] = None
    brand: str
    model: str
    variant_name: str
    current_price: int
    proposed_price: Optional[float] = None
    diff_percent: Optional[float] = None
    reason: str
    source: str
    city: Optional[str] = None
    fetched_at: str
    status: Literal["pending", "approved", "rejected"] = "pending"
    resolved_at: Optional[str] = None


class PriceUnmatchedRecord(BaseModel):
    """Incoming price row that could not be confidently matched to any variant."""
    unmatched_id: str
    run_id: str
    raw_variant_id: Optional[str] = None
    raw_brand: str = ""
    raw_model: str = ""
    raw_variant: str = ""
    incoming_price: Optional[float] = None
    city: Optional[str] = None
    source: str
    fetched_at: str


class PriceUpdateRunLog(BaseModel):
    """Summary log recorded for every automated or manual price update run."""
    run_id: str
    ran_at: str
    provider: str
    status: Literal["success", "partial", "failed", "empty"] = "success"
    checked_count: int = 0
    updated_count: int = 0
    skipped_count: int = 0
    flagged_count: int = 0
    unmatched_count: int = 0
    error_message: Optional[str] = None


class FuelPriceRecord(BaseModel):
    """City-wise fuel & electricity rates + state RTO multiplier used across calculators."""
    city: str
    rto_multiplier: float = 1.15
    petrol_inr: float
    diesel_inr: float
    cng_inr: float
    electricity_inr: float = 8.0
    source: str = "curated_fallback"
    updated_at: str
