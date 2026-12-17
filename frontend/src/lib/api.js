/*
 * PURPOSE: Isolates HTTP requests from UI components.
 * ALGORITHM: Fetch the catalogue, reject non-2xx responses, then parse the JSON payload.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
export async function getCars() {
 const response = await fetch(`${API_BASE_URL}/api/v1/cars`, {headers:{Accept:"application/json"}});
 if (!response.ok) throw new Error(`Catalogue request failed: HTTP ${response.status}`);
 return response.json();
}