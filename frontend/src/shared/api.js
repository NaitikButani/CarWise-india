/**
 * SHARED API CLIENT
 * Summarizes every HTTP call from the React frontend to the FastAPI backend.
 * Uses `VITE_API_BASE_URL` in production (Vercel -> Render) or Vite's `/api` proxy locally.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const ADMIN_PW_STORAGE_KEY = 'carwise_admin_password';

export function getAdminPassword() {
  try {
    return sessionStorage.getItem(ADMIN_PW_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAdminPassword(pw) {
  try {
    if (pw) sessionStorage.setItem(ADMIN_PW_STORAGE_KEY, pw);
    else sessionStorage.removeItem(ADMIN_PW_STORAGE_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAdminPassword() {
  setAdminPassword('');
}

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('/api/')) return `${API_BASE}${url}`;
  return url;
}

async function requestJson(url, options = {}) {
  const { adminAuth, ...fetchOpts } = options;
  const authHeaders = adminAuth && getAdminPassword() ? { 'X-Admin-Password': getAdminPassword() } : {};
  const response = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json', ...authHeaders, ...(fetchOpts.headers || {}) },
    ...fetchOpts,
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const err = new Error(errorBody.detail || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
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
  getCarFlowchart: (carId) => requestJson(`/api/cars/${carId}/flowchart`),
  getModelVariants: (carId) => requestJson(`/api/cars/${carId}/variants`),
  getUpcomingLaunches: () => requestJson('/api/upcoming-launches'),
  getVerificationLogs: (brand = '') =>
    requestJson(`/api/verification-logs${brand ? `?brand=${encodeURIComponent(brand)}` : ''}`),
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

  // Section 9: Admin Panel CRUD, India Brand Directory, Bulk JSON & Exchange Rate (Password Protected)
  verifyAdminPassword: (password) =>
    requestJson('/api/admin/verify', {
      method: 'POST',
      headers: { 'X-Admin-Password': password },
    }),
  getAdminSettings: () => requestJson('/api/admin/settings', { adminAuth: true }),
  getIndiaBrands: () => requestJson('/api/admin/india-brands', { adminAuth: true }),
  importResearchJson: (payload) =>
    requestJson('/api/admin/import-json', {
      method: 'POST',
      adminAuth: true,
      body: JSON.stringify(payload),
    }),
  loadBrandFiles: () =>
    requestJson('/api/admin/load-brand-files', {
      method: 'POST',
      adminAuth: true,
    }),
  updateAdminSettings: (usdToInrRate) =>
    requestJson('/api/admin/settings', {
      method: 'PUT',
      adminAuth: true,
      body: JSON.stringify({ usd_to_inr_rate: Number(usdToInrRate) }),
    }),
  saveAdminCar: (car, isEdit = false) =>
    requestJson(isEdit ? `/api/admin/cars/${car.id}` : '/api/admin/cars', {
      method: isEdit ? 'PUT' : 'POST',
      adminAuth: true,
      body: JSON.stringify(car),
    }),
  deleteAdminCar: (carId) =>
    requestJson(`/api/admin/cars/${carId}`, {
      method: 'DELETE',
      adminAuth: true,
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

  // Section 11: Showroom, Interior & Dealership Photo Pipeline + Admin Moderation
  getShowroomImages: (params = {}) => {
    const cleaned = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    const query = new URLSearchParams(cleaned).toString();
    return requestJson(`/api/showroom-images${query ? `?${query}` : ''}`);
  },
  syncShowroomImages: (payload) =>
    requestJson('/api/showroom-images/sync', {
      method: 'POST',
      adminAuth: true,
      body: JSON.stringify(payload),
    }),
  addShowroomImage: (payload) =>
    requestJson('/api/showroom-images', {
      method: 'POST',
      adminAuth: true,
      body: JSON.stringify(payload),
    }),
  moderateShowroomImage: (imageId, payload) =>
    requestJson(`/api/showroom-images/${encodeURIComponent(imageId)}`, {
      method: 'PATCH',
      adminAuth: true,
      body: JSON.stringify(payload),
    }),
  deleteShowroomImage: (imageId) =>
    requestJson(`/api/showroom-images/${encodeURIComponent(imageId)}`, {
      method: 'DELETE',
      adminAuth: true,
    }),

  // Section 12 & 13: Automatic Price Updates (Surepass + Swappable), History, Review & Fuel Prices
  getVariantPriceHistory: (variantId) =>
    requestJson(`/api/price-updates/history/${encodeURIComponent(variantId)}`),
  getPriceUpdatesStatus: () =>
    requestJson('/api/price-updates/status', { adminAuth: true }),
  runPriceUpdate: (provider = null) =>
    requestJson('/api/price-updates/run', {
      method: 'POST',
      adminAuth: true,
      body: JSON.stringify(provider ? { provider } : {}),
    }),
  importManualPrices: (rawText, format = 'auto') =>
    requestJson('/api/price-updates/import', {
      method: 'POST',
      adminAuth: true,
      body: JSON.stringify({ raw_text: rawText, format }),
    }),
  approvePriceReview: (reviewId) =>
    requestJson(`/api/price-updates/review/${encodeURIComponent(reviewId)}/approve`, {
      method: 'POST',
      adminAuth: true,
    }),
  rejectPriceReview: (reviewId) =>
    requestJson(`/api/price-updates/review/${encodeURIComponent(reviewId)}/reject`, {
      method: 'POST',
      adminAuth: true,
    }),
  getFuelPrices: (city = '') =>
    requestJson(`/api/fuel-prices${city ? `?city=${encodeURIComponent(city)}` : ''}`),
  syncFuelPrices: (payload = null) =>
    requestJson('/api/fuel-prices/sync', {
      method: 'POST',
      adminAuth: true,
      body: JSON.stringify(payload || {}),
    }),
};
