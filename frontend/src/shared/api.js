/**
 * SHARED API CLIENT
 * Summarizes every HTTP call from the React frontend to the FastAPI backend.
 * Uses `VITE_API_BASE_URL` in production (Vercel -> Render) or Vite's `/api` proxy locally.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

async function requestJson(url, options = {}) {
  const response = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.detail || `Request failed (${response.status})`);
  }
  return response.json();
}

export const api = {
  health: () => requestJson('/api/health'),
  getShowcase: () => requestJson('/api/showcase'),

  // Section 3: Compare 2-4 cars with 5-yr & 10-yr TCO, annual km, and EV split
  compareCars: (payload) =>
    requestJson('/api/compare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listCars: (params = {}) => {
    const cleaned = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false)
    );
    const query = new URLSearchParams(cleaned).toString();
    return requestJson(`/api/cars${query ? `?${query}` : ''}`);
  },
  getCarDetails: (carId) => requestJson(`/api/cars/${carId}`),
  getModelVariants: (carId) => requestJson(`/api/cars/${carId}/variants`),
  suggestCars: (q) => requestJson(`/api/cars/suggest?q=${encodeURIComponent(q)}`),

  syncPhotos: (force = false) =>
    requestJson(`/api/cars/sync-photos?force=${force}`, { method: 'POST' }),

  calculateTCO: (payload) =>
    requestJson('/api/tco', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  comparePetrolVsEV: (payload) =>
    requestJson('/api/petrol-vs-ev', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Section 9: Admin Panel CRUD, India Brand Directory, Bulk JSON & Exchange Rate
  getAdminSettings: () => requestJson('/api/admin/settings'),
  getIndiaBrands: () => requestJson('/api/admin/india-brands'),
  importResearchJson: (payload) =>
    requestJson('/api/admin/import-json', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loadBrandFiles: () =>
    requestJson('/api/admin/load-brand-files', {
      method: 'POST',
    }),
  updateAdminSettings: (usdToInrRate) =>
    requestJson('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ usd_to_inr_rate: Number(usdToInrRate) }),
    }),
  saveAdminCar: (car, isEdit = false) =>
    requestJson(isEdit ? `/api/admin/cars/${car.id}` : '/api/admin/cars', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(car),
    }),
  deleteAdminCar: (carId) =>
    requestJson(`/api/admin/cars/${carId}`, {
      method: 'DELETE',
    }),

  // Section 10: Free NHTSA Global Car Directory (Worldwide Makes & Models)
  getGlobalMakes: (q = '') =>
    requestJson(`/api/global-directory/makes${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getGlobalModels: (make) =>
    requestJson(`/api/global-directory/models?make=${encodeURIComponent(make)}`),
  importGlobalCar: (payload) =>
    requestJson('/api/global-directory/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  importMajorGlobalCars: () =>
    requestJson('/api/global-directory/import-major', {
      method: 'POST',
    }),
};
