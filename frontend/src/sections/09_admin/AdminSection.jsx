/**
 * SECTION 9: ADMIN INTERFACE (ADD / EDIT / DELETE CARS & EXCHANGE RATE)
 * Allows maintaining the MongoDB Atlas car catalog without editing code:
 * 1. Configure the USD -> INR exchange rate and auto-convert all non-India cars.
 * 2. Add a new car/variant or click Edit on any existing car to update price,
 *    photo URL, fuel type, safety rating, or specs.
 * 3. Delete cars from the catalog.
 */

import { useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, EyeOff, FileJson, Lock, LogOut, Pencil, Plus, RefreshCw, Save, Shield, Trash2 } from 'lucide-react';
import { api, clearAdminPassword, getAdminPassword, resolveMediaUrl, setAdminPassword } from '../../shared/api';
import { formatINR, formatLakhs } from '../../shared/format';
import PriceReviewPanel from './PriceReviewPanel';

const EMPTY_FORM = {
  id: '',
  brand: '',
  model: '',
  variant: '',
  body_type: 'Compact SUV',
  fuel_type: 'Petrol',
  seating: 5,
  sold_in_india: true,
  international_price_usd: '',
  ex_showroom_inr: 1000000,
  on_road_estimate_inr: 1150000,
  annual_insurance_inr: 24000,
  annual_maintenance_inr: 8500,
  resale_5yr_percent: 54,
  resale_10yr_percent: 34,
  engine: '1.2L Petrol',
  power_bhp: 90,
  torque_nm: 115,
  transmission: '5-Speed Manual',
  transmission_type: 'Manual',
  mileage_display: '19.5 km/l',
  mileage_numeric: 19.5,
  efficiency_unit: 'km/l',
  battery_kwh: '',
  boot_space_litres: 350,
  ground_clearance_mm: 185,
  airbags: 6,
  ncap_rating: 4.0,
  safety_score: 8.0,
  features_score: 8.0,
  space_score: 8.0,
  reliability_score: 8.5,
  image_url: '',
  summary: '',
  catalog_status: 'available',
};

export default function AdminSection() {
  const [cars, setCars] = useState([]);
  const [indiaBrands, setIndiaBrands] = useState([]);
  const [usdRate, setUsdRate] = useState(84.5);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [jsonInput, setJsonInput] = useState('');
  const [importingJson, setImportingJson] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Admin Password Authentication State (never hardcode password in frontend bundle)
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAdminPassword()));
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [verifyingAuth, setVerifyingAuth] = useState(false);

  const handleAuthError = (err) => {
    const msg = typeof err === 'string' ? err : err?.message || 'Admin request failed.';
    if (err?.status === 401 || msg.toLowerCase().includes('admin password')) {
      clearAdminPassword();
      setIsAuthenticated(false);
      setAuthError('Session expired or invalid password. Please sign in again.');
      return;
    }
    setError(msg);
  };

  // Showroom, Interior & Dealership Photo Moderation State
  const [showroomMeta, setShowroomMeta] = useState({
    youtube_configured: false,
    places_configured: false,
    default_city: 'Mumbai',
    items: [],
  });
  const [photoFilterBrand, setPhotoFilterBrand] = useState('All');
  const [photoFilterSource, setPhotoFilterSource] = useState('All');
  const [syncConfig, setSyncConfig] = useState({
    wikimedia: true,
    youtube: true,
    places: true,
    city: 'Mumbai',
    limit_models: 20,
  });
  const [syncingShowroom, setSyncingShowroom] = useState(false);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const [newPhotoForm, setNewPhotoForm] = useState({
    model_id: '',
    category: 'interior',
    title: '',
    image_url: '',
  });

  const distinctModels = useMemo(() => {
    const map = new Map();
    cars.forEach((c) => {
      const mId = c.model_id || `${c.brand}-${c.model}`.toLowerCase().replace(/\s+/g, '-');
      if (!map.has(mId)) {
        map.set(mId, { model_id: mId, brand: c.brand, model: c.model });
      }
    });
    return [...map.values()].sort((a, b) => `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`));
  }, [cars]);

  const loadShowroomImages = async (brandVal = photoFilterBrand, sourceVal = photoFilterSource) => {
    try {
      const res = await api.getShowroomImages({
        brand: brandVal === 'All' ? '' : brandVal,
        source: sourceVal === 'All' ? '' : sourceVal,
      });
      setShowroomMeta(res);
    } catch {
      // Ignore quietly if offline
    }
  };

  const loadAll = async () => {
    try {
      const [list, settings, dir, showroom] = await Promise.all([
        api.listCars(),
        api.getAdminSettings(),
        api.getIndiaBrands().catch(() => ({ brands: [] })),
        api.getShowroomImages().catch(() => ({ youtube_configured: false, places_configured: false, default_city: 'Mumbai', items: [] })),
      ]);
      setCars(list);
      setUsdRate(settings.usd_to_inr_rate);
      setIndiaBrands(dir.brands || []);
      setShowroomMeta(showroom);
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleBulkJsonImport = async () => {
    setError('');
    setMessage('');
    let parsed;
    try {
      parsed = JSON.parse(jsonInput);
    } catch {
      setError('Invalid JSON format. Please paste valid JSON matching the research schema.');
      return;
    }
    setImportingJson(true);
    try {
      const res = await api.importResearchJson(parsed);
      setMessage(
        `Imported ${res.imported_count} variants into MongoDB Atlas (skipped ${res.skipped_discontinued} discontinued models).`
      );
      setJsonInput('');
      loadAll();
    } catch (err) {
      handleAuthError(err);
    } finally {
      setImportingJson(false);
    }
  };

  const handleLoadBrandFiles = async () => {
    setError('');
    setMessage('');
    setImportingJson(true);
    try {
      const res = await api.loadBrandFiles();
      if (res.files_loaded === 0) {
        setMessage(res.message || 'No cars_*.json files found in backend/data/brands/.');
      } else {
        const names = (res.brands || []).map((b) => `${b.brand} (${b.imported_count})`).join(', ');
        setMessage(`Loaded ${res.files_loaded} brand files (${res.total_imported} variants): ${names}`);
      }
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setImportingJson(false);
    }
  };

  const handleImportMajorWorldApi = async () => {
    setError('');
    setMessage('');
    setImportingJson(true);
    try {
      const res = await api.importMajorGlobalCars();
      setMessage(
        `World API Sync complete: ${res.major_brands_matched} major global brands checked, ${res.inserted_count} new global models inserted into MongoDB Atlas.`
      );
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setImportingJson(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadAll();
    }
  }, [isAuthenticated]);

  const handleSaveRate = async () => {
    setError('');
    setMessage('');
    try {
      const res = await api.updateAdminSettings(usdRate);
      setMessage(`Updated exchange rate to ₹${res.usd_to_inr_rate}/USD and re-converted global cars.`);
      loadAll();
    } catch (err) {
      handleAuthError(err);
    }
  };

  const startEdit = (car) => {
    setEditingId(car.id);
    setForm({
      id: car.id,
      brand: car.brand,
      model: car.model,
      variant: car.variant,
      body_type: car.body_type,
      fuel_type: car.fuel_type,
      seating: car.seating,
      sold_in_india: car.sold_in_india,
      international_price_usd: car.international_price_usd || '',
      ex_showroom_inr: car.ex_showroom_inr,
      on_road_estimate_inr: car.on_road_estimate_inr,
      annual_insurance_inr: car.annual_insurance_inr,
      annual_maintenance_inr: car.annual_maintenance_inr,
      resale_5yr_percent: car.resale_5yr_percent,
      resale_10yr_percent: car.resale_10yr_percent,
      engine: car.specs.engine,
      power_bhp: car.specs.power_bhp,
      torque_nm: car.specs.torque_nm,
      transmission: car.specs.transmission,
      transmission_type: car.specs.transmission_type,
      mileage_display: car.specs.mileage_display,
      mileage_numeric: car.specs.mileage_numeric,
      efficiency_unit: car.specs.efficiency_unit,
      battery_kwh: car.specs.battery_kwh || '',
      boot_space_litres: car.specs.boot_space_litres,
      ground_clearance_mm: car.specs.ground_clearance_mm,
      airbags: car.specs.airbags,
      ncap_rating: car.specs.ncap_rating,
      safety_score: car.scores.safety,
      features_score: car.scores.features,
      space_score: car.scores.space,
      reliability_score: car.scores.reliability,
      image_url: car.image_url || '',
      summary: car.summary,
      catalog_status: car.catalog_status,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveCar = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    const slugId =
      form.id.trim() ||
      `${form.brand}-${form.model}-${form.fuel_type}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');

    const payload = {
      id: slugId,
      brand: form.brand.trim(),
      model: form.model.trim(),
      variant: form.variant.trim() || 'Base / Top',
      body_type: form.body_type,
      fuel_type: form.fuel_type,
      seating: Number(form.seating),
      sold_in_india: Boolean(form.sold_in_india),
      international_price_usd: form.international_price_usd ? Number(form.international_price_usd) : null,
      price_label: form.sold_in_india ? 'Ex-Showroom (India)' : 'Not sold in India – converted price',
      ex_showroom_inr: Number(form.ex_showroom_inr),
      on_road_estimate_inr: Number(form.on_road_estimate_inr),
      annual_insurance_inr: Number(form.annual_insurance_inr),
      annual_maintenance_inr: Number(form.annual_maintenance_inr),
      resale_5yr_percent: Number(form.resale_5yr_percent),
      resale_10yr_percent: Number(form.resale_10yr_percent),
      specs: {
        engine: form.engine,
        power_bhp: Number(form.power_bhp),
        torque_nm: Number(form.torque_nm),
        transmission: form.transmission,
        transmission_type: form.transmission_type,
        mileage_display: form.mileage_display,
        mileage_numeric: Number(form.mileage_numeric),
        efficiency_unit: form.efficiency_unit,
        battery_kwh: form.battery_kwh ? Number(form.battery_kwh) : null,
        boot_space_litres: Number(form.boot_space_litres),
        ground_clearance_mm: Number(form.ground_clearance_mm),
        airbags: Number(form.airbags),
        ncap_rating: Number(form.ncap_rating),
        ncap_body: 'GNCAP / BNCAP',
      },
      scores: {
        safety: Number(form.safety_score),
        features: Number(form.features_score),
        space: Number(form.space_score),
        reliability: Number(form.reliability_score),
      },
      features_list: ['ABS & EBD', `${form.airbags} Airbags`],
      pros: ['Added via Admin Panel'],
      cons: ['Verify variant-specific equipment'],
      image_url: form.image_url.trim() || null,
      summary: form.summary.trim() || `${form.brand} ${form.model} (${form.fuel_type})`,
      catalog_status: form.catalog_status,
      photo_source: form.image_url.trim() ? 'admin' : 'none',
    };

    try {
      await api.saveAdminCar(payload, Boolean(editingId));
      setMessage(`${editingId ? 'Updated' : 'Added'} ${payload.brand} ${payload.model} in MongoDB.`);
      setEditingId(null);
      setForm(EMPTY_FORM);
      loadAll();
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleDelete = async (carId) => {
    setError('');
    setMessage('');
    try {
      await api.deleteAdminCar(carId);
      setMessage(`Deleted ${carId}.`);
      loadAll();
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleSyncShowroomPhotos = async () => {
    setError('');
    setMessage('');
    const sources = ['wikimedia', 'youtube', 'places'].filter((s) => syncConfig[s]);
    if (sources.length === 0) {
      setError('Select at least one photo source to sync.');
      return;
    }
    setSyncingShowroom(true);
    try {
      const res = await api.syncShowroomImages({
        sources,
        city: syncConfig.city,
        limit_models: Number(syncConfig.limit_models) || 20,
        brand_filter: photoFilterBrand === 'All' ? null : photoFilterBrand,
      });
      setMessage(
        `Photo Pipeline Sync: processed ${res.models_processed} models, cached ${res.photos_inserted} new photos.`
      );
      await loadShowroomImages();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncingShowroom(false);
    }
  };

  const handleAddCustomPhoto = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const chosen = distinctModels.find((m) => m.model_id === newPhotoForm.model_id);
    if (!chosen) {
      setError('Please select a car model first.');
      return;
    }
    try {
      await api.addShowroomImage({
        brand: chosen.brand,
        model: chosen.model,
        model_id: chosen.model_id,
        category: newPhotoForm.category,
        title: newPhotoForm.title,
        image_url: newPhotoForm.image_url,
        source: 'admin',
      });
      setMessage(`Added ${newPhotoForm.category} photo for ${chosen.brand} ${chosen.model}.`);
      setNewPhotoForm((p) => ({ ...p, title: '', image_url: '' }));
      await loadShowroomImages();
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleToggleVerifyPhoto = async (item) => {
    try {
      await api.moderateShowroomImage(item.image_id, { verified: !item.verified });
      await loadShowroomImages();
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleDeleteShowroomPhoto = async (imageId) => {
    try {
      await api.deleteShowroomImage(imageId);
      setMessage('Removed distracting thumbnail from live car galleries.');
      await loadShowroomImages();
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setVerifyingAuth(true);
    try {
      await api.verifyAdminPassword(passwordInput);
      setAdminPassword(passwordInput);
      setPasswordInput('');
      setIsAuthenticated(true);
    } catch (err) {
      setAuthError(err.message || 'Invalid Admin password.');
    } finally {
      setVerifyingAuth(false);
    }
  };

  const handleAdminLogout = () => {
    clearAdminPassword();
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) {
    return (
      <section className="mx-auto max-w-md py-10">
        <form
          onSubmit={handleAdminLogin}
          className="space-y-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-red-500" />
            <h1 className="text-xl font-extrabold text-zinc-900 dark:text-white">
              Admin Console Login
            </h1>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Enter your server <code>ADMIN_PASSWORD</code> to review flagged prices, inspect unmatched
            feeds, trigger updates, and manage the catalog.
          </p>
          {authError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
              {authError}
            </div>
          )}
          <input
            type="password"
            required
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Admin password"
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-red-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
          />
          <button
            type="submit"
            disabled={verifyingAuth}
            className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-white hover:bg-red-500 disabled:opacity-60"
          >
            {verifyingAuth ? 'Verifying...' : 'Unlock Admin Dashboard'}
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {/* Exchange Rate Config */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-red-500" />
            <div>
              <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white">
                Admin Catalog, Price Review &amp; Currency Manager
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Review flagged &gt;15% price changes, run Surepass/manual updates, moderate photos,
                and configure USD → INR conversion.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-950">
              <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">1 USD = ₹</span>
              <input
                type="number"
                step="0.5"
                value={usdRate}
                onChange={(e) => setUsdRate(Number(e.target.value))}
                className="w-20 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleSaveRate}
                className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500"
              >
                Apply Rate
              </button>
            </div>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-700 hover:border-red-500 dark:border-zinc-700 dark:text-zinc-300"
            >
              <LogOut className="h-3.5 w-3.5" /> Lock
            </button>
          </div>
        </div>
      </div>

      {message && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Automatic Price Update & Safety Review Panel */}
      <PriceReviewPanel
        onDataChanged={loadAll}
        onNotify={(msg) => {
          setError('');
          setMessage(msg);
        }}
        onError={handleAuthError}
      />

      {/* 50-Brand India Market Directory Tracker */}
      {indiaBrands.length > 0 && (
        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
            India Market Directory ({indiaBrands.length} Brands from CarDekho List)
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Click any brand below to pre-fill the Add Car form, or paste researched JSON below.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {indiaBrands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setForm((p) => ({ ...p, brand: b.name }))}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  b.variant_count > 0
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : b.status === 'upcoming'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400'
                }`}
                title={`${b.category} • ${b.status} • ${b.variant_count} variants in DB`}
              >
                {b.name} ({b.variant_count})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bulk Research JSON Importer */}
      <div className="space-y-3 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex items-center gap-2">
          <FileJson className="h-5 w-5 text-red-500" />
          <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
            Bulk Import Brand Research JSON
          </h2>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Paste any brand lineup JSON matching{' '}
          <code>{`{ brand_id, brand, models: [{ id, name, body_type, status, price_min, price_max, variants }] }`}</code>{' '}
          (or load saved <code>backend/data/brands/cars_*.json</code> files) into MongoDB Atlas.
        </p>
        <textarea
          rows={4}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          placeholder='{"brand_id": 1, "brand": "Maruti Suzuki", "models": [...]}'
          className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-900 focus:border-red-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={importingJson || !jsonInput.trim()}
            onClick={handleBulkJsonImport}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white hover:bg-red-600 disabled:opacity-50 dark:bg-red-600 dark:hover:bg-red-500"
          >
            <FileJson className="h-4 w-4" />
            {importingJson ? 'Importing Variants...' : 'Import JSON into MongoDB'}
          </button>
          <button
            type="button"
            disabled={importingJson}
            onClick={handleLoadBrandFiles}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wide text-zinc-800 hover:border-red-500 hover:text-red-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <FileJson className="h-4 w-4" />
            Load cars_*.json Files
          </button>
          <button
            type="button"
            disabled={importingJson}
            onClick={handleImportMajorWorldApi}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wide text-zinc-800 hover:border-red-500 hover:text-red-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <FileJson className="h-4 w-4" />
            Sync Major Global Brands (World API)
          </button>
        </div>
      </div>

      {/* Showroom, Interior & Dealership Photo Pipeline & Moderation */}
      <div className="space-y-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-red-500" />
            <div>
              <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                Showroom, Interior &amp; Dealership Photo Moderation ({showroomMeta.items?.length || 0} Cached)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Caches YouTube Data API v3 walkaround thumbnails, Google Places dealership photos &amp; Wikimedia interior shots in MongoDB. Delete any thumbnail with distracting text overlays.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            <span
              className={`rounded-full px-2.5 py-1 ${
                showroomMeta.youtube_configured
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              YouTube Data API v3: {showroomMeta.youtube_configured ? 'Connected' : 'Add YOUTUBE_API_KEY in .env'}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 ${
                showroomMeta.places_configured
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              Google Places API: {showroomMeta.places_configured ? 'Connected' : 'Optional (GOOGLE_PLACES_API_KEY)'}
            </span>
          </div>
        </div>

        {/* Batch Pipeline Sync Controls */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
          <label className="flex items-center gap-1.5 font-semibold">
            <input
              type="checkbox"
              checked={syncConfig.wikimedia}
              onChange={(e) => setSyncConfig((p) => ({ ...p, wikimedia: e.target.checked }))}
              className="accent-red-600"
            />
            Wikimedia (Ext + Int)
          </label>
          <label className="flex items-center gap-1.5 font-semibold">
            <input
              type="checkbox"
              checked={syncConfig.youtube}
              onChange={(e) => setSyncConfig((p) => ({ ...p, youtube: e.target.checked }))}
              className="accent-red-600"
            />
            YouTube Walkaround
          </label>
          <label className="flex items-center gap-1.5 font-semibold">
            <input
              type="checkbox"
              checked={syncConfig.places}
              onChange={(e) => setSyncConfig((p) => ({ ...p, places: e.target.checked }))}
              className="accent-red-600"
            />
            Places Showroom
          </label>
          <input
            type="text"
            value={syncConfig.city}
            onChange={(e) => setSyncConfig((p) => ({ ...p, city: e.target.value }))}
            placeholder="City (e.g. Mumbai)"
            className="w-28 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
          />
          <label className="flex items-center gap-1 text-zinc-500">
            Batch:
            <input
              type="number"
              min="1"
              max="200"
              value={syncConfig.limit_models}
              onChange={(e) => setSyncConfig((p) => ({ ...p, limit_models: e.target.value }))}
              className="w-16 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>
          <button
            type="button"
            disabled={syncingShowroom}
            onClick={handleSyncShowroomPhotos}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 font-bold uppercase tracking-wide text-white hover:bg-red-500 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingShowroom ? 'animate-spin' : ''}`} />
            {syncingShowroom ? 'Syncing...' : 'Run Photo Sync'}
          </button>
        </div>

        {/* Manual Attach Interior / Showroom Photo URL */}
        <form onSubmit={handleAddCustomPhoto} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <select
            required
            value={newPhotoForm.model_id}
            onChange={(e) => setNewPhotoForm((p) => ({ ...p, model_id: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="">Select Car Model...</option>
            {distinctModels.map((m) => (
              <option key={m.model_id} value={m.model_id}>
                {m.brand} {m.model}
              </option>
            ))}
          </select>
          <select
            value={newPhotoForm.category}
            onChange={(e) => setNewPhotoForm((p) => ({ ...p, category: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="interior">Interior</option>
            <option value="showroom">Showroom</option>
            <option value="exterior">Exterior</option>
            <option value="dealership">Dealership</option>
            <option value="details">Details</option>
          </select>
          <input
            placeholder="Caption (e.g. Creta Dashboard)"
            value={newPhotoForm.title}
            onChange={(e) => setNewPhotoForm((p) => ({ ...p, title: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          />
          <input
            required
            placeholder="https://... photo URL"
            value={newPhotoForm.image_url}
            onChange={(e) => setNewPhotoForm((p) => ({ ...p, image_url: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-bold uppercase text-white hover:bg-red-600 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <Plus className="h-3.5 w-3.5" /> Add Photo
          </button>
        </form>

        {/* Filter & Moderation Grid */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={photoFilterBrand}
            onChange={(e) => {
              const val = e.target.value;
              setPhotoFilterBrand(val);
              loadShowroomImages(val, photoFilterSource);
            }}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="All">All Brands</option>
            {[...new Set(distinctModels.map((m) => m.brand))].map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <select
            value={photoFilterSource}
            onChange={(e) => {
              const val = e.target.value;
              setPhotoFilterSource(val);
              loadShowroomImages(photoFilterBrand, val);
            }}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="All">All Sources</option>
            <option value="youtube_walkaround">YouTube Walkaround</option>
            <option value="youtube_interior">YouTube Interior</option>
            <option value="google_places">Google Places Showroom</option>
            <option value="wikimedia">Wikimedia Commons</option>
            <option value="brand_json">Catalog Hero</option>
            <option value="admin">Admin Added</option>
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {(showAllPhotos ? showroomMeta.items : (showroomMeta.items || []).slice(0, 16)).map((item) => (
            <div
              key={item.image_id}
              className={`overflow-hidden rounded-2xl border p-2 transition ${
                item.verified
                  ? 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950'
                  : 'border-amber-500/40 bg-amber-500/5 opacity-70'
              }`}
            >
              <div className="relative h-28 overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800">
                <img
                  src={resolveMediaUrl(item.image_url)}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-2 top-2 rounded bg-zinc-950/80 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                  {item.category} • {item.source}
                </span>
              </div>
              <p className="mt-2 truncate text-xs font-bold text-zinc-900 dark:text-white">
                {item.brand} {item.model}
              </p>
              <p className="truncate text-[10px] text-zinc-500">{item.title}</p>
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleVerifyPhoto(item)}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                    item.verified
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {item.verified ? <CheckCircle2 className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  {item.verified ? 'Verified' : 'Hidden'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteShowroomPhoto(item.image_id)}
                  className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 p-1 text-rose-600 hover:bg-rose-500/10"
                  title="Delete thumbnail (will stay hidden on future syncs)"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        {(showroomMeta.items?.length || 0) > 16 && (
          <button
            type="button"
            onClick={() => setShowAllPhotos((prev) => !prev)}
            className="text-xs font-bold text-red-600 hover:underline dark:text-red-400"
          >
            {showAllPhotos ? 'Show Fewer Photos' : `Show All ${showroomMeta.items.length} Cached Photos`}
          </button>
        )}
      </div>

      {/* Add / Edit Car Form */}
      <form
        onSubmit={handleSaveCar}
        className="space-y-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-900 dark:text-white">
            <Plus className="h-5 w-5 text-red-500" />
            {editingId ? `Editing: ${editingId}` : 'Add New Car / Variant'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
              className="text-xs font-semibold text-zinc-500 hover:text-red-500"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            required
            placeholder="Brand (e.g. Tata)"
            value={form.brand}
            onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <input
            required
            placeholder="Model (e.g. Curvv)"
            value={form.model}
            onChange={(e) => setForm((p) => ({ ...p, model: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <input
            placeholder="Variant (e.g. Creative+)"
            value={form.variant}
            onChange={(e) => setForm((p) => ({ ...p, variant: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <select
            value={form.fuel_type}
            onChange={(e) => setForm((p) => ({ ...p, fuel_type: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            {['Petrol', 'Diesel', 'CNG', 'EV', 'Strong Hybrid', 'Mild Hybrid', 'Plug-in Hybrid'].map(
              (f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              )
            )}
          </select>

          <select
            value={form.body_type}
            onChange={(e) => setForm((p) => ({ ...p, body_type: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            {['Hatchback', 'Sedan', 'Compact SUV', 'SUV', 'MPV', 'Coupe', 'Crossover'].map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <input
            type="number"
            required
            placeholder="Ex-Showroom INR"
            value={form.ex_showroom_inr}
            onChange={(e) => setForm((p) => ({ ...p, ex_showroom_inr: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <input
            type="number"
            required
            placeholder="On-Road Est. INR"
            value={form.on_road_estimate_inr}
            onChange={(e) => setForm((p) => ({ ...p, on_road_estimate_inr: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <input
            placeholder="Mileage Display (e.g. 20.5 km/l)"
            value={form.mileage_display}
            onChange={(e) => setForm((p) => ({ ...p, mileage_display: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />

          <input
            type="number"
            step="0.1"
            placeholder="Mileage Numeric (e.g. 20.5)"
            value={form.mileage_numeric}
            onChange={(e) => setForm((p) => ({ ...p, mileage_numeric: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <input
            placeholder="Verified Image URL (leave blank for placeholder)"
            value={form.image_url}
            onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 lg:col-span-2"
          />
          <label className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-950">
            <input
              type="checkbox"
              checked={form.sold_in_india}
              onChange={(e) => setForm((p) => ({ ...p, sold_in_india: e.target.checked }))}
              className="accent-red-600"
            />
            Sold in India (uncheck for USD converted)
          </label>
        </div>

        {!form.sold_in_india && (
          <input
            type="number"
            placeholder="International Price (USD)"
            value={form.international_price_usd}
            onChange={(e) => setForm((p) => ({ ...p, international_price_usd: e.target.value }))}
            className="w-full max-w-xs rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-white hover:bg-red-500"
        >
          <Save className="h-4 w-4" />
          {editingId ? 'Save Changes' : 'Add Car to MongoDB'}
        </button>
      </form>

      {/* Catalog Table */}
      <div className="overflow-x-auto rounded-3xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
              <th className="p-3.5">Car &amp; Variant</th>
              <th className="p-3.5">Fuel</th>
              <th className="p-3.5">Market</th>
              <th className="p-3.5">Price (INR)</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {cars.map((car) => (
              <tr key={car.id}>
                <td className="p-3.5 font-semibold text-zinc-900 dark:text-white">
                  {car.brand} {car.model}
                  <span className="block text-xs font-normal text-zinc-500">{car.variant}</span>
                </td>
                <td className="p-3.5 text-xs">{car.fuel_type}</td>
                <td className="p-3.5 text-xs">
                  {car.sold_in_india ? 'India' : `Global ($${car.international_price_usd})`}
                </td>
                <td className="p-3.5 text-xs font-bold">
                  {formatINR(car.ex_showroom_inr)} ({formatLakhs(car.ex_showroom_inr)})
                </td>
                <td className="p-3.5 text-right">
                  <div className="inline-flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(car)}
                      className="rounded-lg border border-zinc-200 p-1.5 text-zinc-700 hover:border-red-500 dark:border-zinc-700 dark:text-zinc-300"
                      title="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(car.id)}
                      className="rounded-lg border border-zinc-200 p-1.5 text-rose-600 hover:bg-rose-500/10 dark:border-zinc-700"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
