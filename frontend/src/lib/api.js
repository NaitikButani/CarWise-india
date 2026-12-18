/*
 * PURPOSE: Keep HTTP communication between the React UI and FastAPI in one place.
 * LIBRARIES: Browser Fetch API; no HTTP client package is needed.
 * ALGORITHM: Request a bounded page -> validate HTTP status -> unwrap items -> map
 * backend snake_case fields into the camelCase view model consumed by App.jsx.
 * DATA FLOW: App useEffect -> getCars() -> FastAPI -> normalized card records -> UI.
 * CUSTOMIZE: Set VITE_API_BASE_URL in frontend/.env.local when the API uses another host.
 */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

function toCardModel(car) {
  const brand = car.brand || car.make || car.brand_name || "Unknown brand";
  const model = car.model || car.model_name || car.name || "Unknown model";
  const rawPrice = car.price ?? car.price_min_inr ?? car.ex_showroom_price_inr ?? car.amount ?? 0;

  return {
    id: String(car.id || car._id || car.variant_id || car.model_id || `${brand}-${model}`),
    modelId: car.modelId || car.model_id || "",
    variantId: car.variantId || car.variant_id || "",
    variantVerified: car.variantVerified === true,
    priceVerified: car.priceVerified === true,
    brand,
    model,
    variant: car.variant || car.variant_name || car.name_of_variant || "Explore available variants",
    bodyType: car.bodyType || car.body_type || car.category || "",
    fuel: car.fuel || car.fuel_type || "",
    mileage: car.mileage ? `${car.mileage} ${car.mileageUnit || "km/l"}` : car.range || car.range_km || "—",
    transmission: car.transmission || "",
    price: Number(rawPrice) || 0,
    image: car.image || car.image_url || car.primary_image_url || "",
    imageSource: car.imageSource || car.image_source || "",
    imageOfficial: car.imageOfficial === true || car.image_official === true,
    tag: car.tag || car.body_type || car.category || "Explore",
  };
}

/**
 * Fetch only the verified V2 showroom catalogue. Errors propagate to App.jsx so
 * it can show a connection state instead of silently rendering stale sample cars.
 */
export async function getCars() {
  const response = await fetch(`${API_BASE_URL}/api/v1/cars/catalogue?limit=500&sort=name_asc`, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Car catalogue request failed (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  const records = Array.isArray(payload) ? payload : payload.items;
  if (!Array.isArray(records)) {
    throw new Error("The car catalogue API returned an unexpected response.");
  }

  return records.map(toCardModel);
}


/**
 * Load the normalized detail records for a selected catalogue variant.
 * The endpoint is read-only and returns only public catalogue information.
 */
export async function getCarDetails(car) {
  if (!car?.modelId || !car?.variantId) return null;
  const response = await fetch(
    `${API_BASE_URL}/api/v1/cars/catalogue/${encodeURIComponent(car.modelId)}/${encodeURIComponent(car.variantId)}`,
    { headers: { Accept: "application/json" } }
  );
  if (!response.ok) throw new Error(`Car detail request failed (HTTP ${response.status}).`);
  return response.json();
}
