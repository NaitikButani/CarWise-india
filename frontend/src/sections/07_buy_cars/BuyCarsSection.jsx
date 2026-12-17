/**
 * SECTION 7: ALL CARS & VARIANTS CATALOG WITH SPEC + COLOUR FILTERS
 * Displays EVERY brand, model, and variant loaded from `/data/cars_[brand_id].json`
 * (using filter/map, never find), with Indian Rupee formatting, spec filters,
 * matte / dual-tone / colour-family filters, swatch previews, and mobile-friendly cards.
 */

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calculator, Scale, Search, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { ColourSwatchCircle } from '../../shared/AvailableColoursSection';
import CarGalleryCarousel from '../../shared/CarGalleryCarousel';
import { COLOUR_FAMILIES } from '../../shared/colourUtils';
import { api } from '../../shared/api';
import { useCompare } from '../../shared/CompareContext';
import { formatINR, formatLakhs } from '../../shared/format';

const FUEL_TYPES = ['Any', 'Petrol', 'Diesel', 'CNG', 'EV', 'Strong Hybrid', 'Mild Hybrid', 'Plug-in Hybrid'];
const BODY_TYPES = ['Any', 'Hatchback', 'Sedan', 'Compact SUV', 'SUV', 'MPV', 'Coupe', 'Crossover', 'Pickup', 'Convertible'];
const TRANSMISSIONS = ['Any', 'Manual', 'AMT', 'AT', 'CVT', 'DCT', 'e-CVT', 'Single-Speed EV'];
const PAGE_SIZE = 36;

export default function BuyCarsSection() {
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';
  const initialBrand = searchParams.get('brand') || 'Any';

  const { selectedIds, toggleCompare } = useCompare();
  const [showFilters, setShowFilters] = useState(true);
  const [cars, setCars] = useState([]);
  const [brands, setBrands] = useState([]);
  const [searchSuggestions, setSearchSuggestions] = useState({ corrected_query: null, brands: [], cars: [] });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    search: initialSearch,
    brand: initialBrand,
    max_budget: 50000000,
    fuel_type: 'Any',
    body_type: 'Any',
    transmission_type: 'Any',
    min_seating: '',
    has_matte: false,
    has_dual_tone: false,
    colour_family: 'Any',
  });

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      search: searchParams.get('search') || '',
      brand: searchParams.get('brand') || 'Any',
    }));
    setVisibleCount(PAGE_SIZE);
  }, [searchParams]);

  // Fetch typo autocorrect + brand/model quick suggestions whenever search input changes
  useEffect(() => {
    const q = filters.search.trim();
    if (!q) {
      setSearchSuggestions({ corrected_query: null, brands: [], cars: [] });
      return;
    }
    const timer = setTimeout(() => {
      api
        .suggestCars(q)
        .then((res) => setSearchSuggestions(res || { corrected_query: null, brands: [], cars: [] }))
        .catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [filters.search]);

  // Load distinct brand options across all loaded models/variants
  useEffect(() => {
    api
      .listCars()
      .then((all) => {
        const unique = [...new Set(all.map((c) => c.brand))].sort();
        setBrands(unique);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError('');
    setVisibleCount(PAGE_SIZE);
    const queryParams = {
      search: filters.search,
      brand: filters.brand,
      max_budget: filters.max_budget >= 50000000 ? '' : filters.max_budget,
      fuel_type: filters.fuel_type,
      body_type: filters.body_type,
      transmission_type: filters.transmission_type,
      min_seating: filters.min_seating,
      has_matte: filters.has_matte ? 'true' : '',
      has_dual_tone: filters.has_dual_tone ? 'true' : '',
      colour_family: filters.colour_family,
    };
    api
      .listCars(queryParams)
      .then((list) => setCars(list))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [filters]);

  const resetFilters = () => {
    setFilters({
      search: '',
      brand: 'Any',
      max_budget: 50000000,
      fuel_type: 'Any',
      body_type: 'Any',
      transmission_type: 'Any',
      min_seating: '',
      has_matte: false,
      has_dual_tone: false,
      colour_family: 'Any',
    });
  };

  const visibleCars = cars.slice(0, visibleCount);

  return (
    <section className="space-y-6">
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white">
              Indian Cars &amp; Variants Catalog
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Showing {cars.length} variants across {brands.length} brands in Indian Rupees (INR).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-600 hover:border-red-500 hover:text-red-500 dark:border-zinc-700 dark:text-zinc-300"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-100 px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <SlidersHorizontal className="h-4 w-4 text-red-500" />
              {showFilters ? 'Hide Filters' : 'Filters'}
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="mt-5 space-y-4 border-t border-zinc-100 pt-5 dark:border-zinc-800">
            {/* Core Search + Spec Filters */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                  placeholder="Search brand, model, variant..."
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm text-zinc-900 focus:border-red-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                />
              </div>

              <select
                value={filters.brand}
                onChange={(e) => setFilters((p) => ({ ...p, brand: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                <option value="Any">Brand: All ({brands.length})</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-950">
                <div className="flex justify-between text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                  <span>Max Budget</span>
                  <span className="text-red-600 dark:text-red-400">
                    {filters.max_budget >= 50000000 ? 'All Budgets' : formatLakhs(filters.max_budget)}
                  </span>
                </div>
                <input
                  type="range"
                  min="400000"
                  max="50000000"
                  step="200000"
                  value={filters.max_budget}
                  onChange={(e) => setFilters((p) => ({ ...p, max_budget: Number(e.target.value) }))}
                  className="mt-1 h-1.5 w-full accent-red-600"
                />
              </div>

              <select
                value={filters.fuel_type}
                onChange={(e) => setFilters((p) => ({ ...p, fuel_type: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                {FUEL_TYPES.map((f) => (
                  <option key={f} value={f}>
                    Fuel: {f}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                value={filters.body_type}
                onChange={(e) => setFilters((p) => ({ ...p, body_type: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                {BODY_TYPES.map((b) => (
                  <option key={b} value={b}>
                    Body: {b}
                  </option>
                ))}
              </select>

              <select
                value={filters.transmission_type}
                onChange={(e) => setFilters((p) => ({ ...p, transmission_type: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                {TRANSMISSIONS.map((t) => (
                  <option key={t} value={t}>
                    Gearbox: {t}
                  </option>
                ))}
              </select>

              <select
                value={filters.min_seating}
                onChange={(e) => setFilters((p) => ({ ...p, min_seating: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                <option value="">Seating: Any</option>
                <option value="4">4+ Seater</option>
                <option value="5">5+ Seater</option>
                <option value="7">7+ Seater</option>
              </select>

              <select
                value={filters.colour_family}
                onChange={(e) => setFilters((p) => ({ ...p, colour_family: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                <option value="Any">Colour Family: All</option>
                {COLOUR_FAMILIES.map((cf) => (
                  <option key={cf} value={cf}>
                    Colour: {cf}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Brand / Model Suggestions & Typo Autocorrect Strip */}
            {filters.search.trim() &&
              (searchSuggestions.corrected_query ||
                searchSuggestions.brands?.length > 0 ||
                searchSuggestions.cars?.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
                  {searchSuggestions.corrected_query && (
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((p) => ({ ...p, search: searchSuggestions.corrected_query }))
                      }
                      className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-bold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                    >
                      Did you mean: {searchSuggestions.corrected_query}?
                    </button>
                  )}
                  {(searchSuggestions.brands || []).map((b) => (
                    <button
                      key={b.brand}
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, brand: b.brand, search: '' }))}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-bold text-zinc-800 hover:border-red-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      Brand: {b.brand} ({b.model_count})
                    </button>
                  ))}
                  {(searchSuggestions.cars || []).slice(0, 4).map((c) => (
                    <Link
                      key={c.id}
                      to={`/cars/${c.id}`}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-semibold text-red-600 hover:border-red-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400"
                    >
                      {c.brand} {c.model} ({formatLakhs(c.price_min_inr)})
                    </Link>
                  ))}
                </div>
              )}

            {/* Colour Option Toggles (Matte & Dual-tone) */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, has_matte: !p.has_matte }))}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  filters.has_matte
                    ? 'border-red-600 bg-red-600 text-white shadow-sm'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-red-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300'
                }`}
              >
                Has matte paint option
              </button>

              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, has_dual_tone: !p.has_dual_tone }))}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  filters.has_dual_tone
                    ? 'border-red-600 bg-red-600 text-white shadow-sm'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-red-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300'
                }`}
              >
                Has dual-tone option
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
          Loading car variants...
        </div>
      ) : cars.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
          <p>No car variants matched your active filters. Try clearing or relaxing one filter.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCars.map((car) => {
              const isCompared = selectedIds.includes(car.id);
              const availColours = car.available_colours || car.colours || [];
              return (
                <article
                  key={car.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:border-red-500/70 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div>
                    <CarGalleryCarousel
                      car={car}
                      variant="card"
                      heightClass="h-44"
                      topLeftBadge={
                        car.launch_note ? (
                          <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold uppercase text-zinc-950">
                            {car.launch_note}
                          </span>
                        ) : null
                      }
                    />

                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                            {car.brand} {car.model}
                          </h2>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {car.variant} • {car.fuel_type} • {car.specs.transmission_type}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                            MY {car.model_year || 2026} • {car.launch_date || car.availability_status || 'On Sale'} • {car.verification_status?.includes('Seed') ? 'Verify Live' : 'Verified'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-base font-extrabold text-red-600 dark:text-red-400">
                            {formatLakhs(car.ex_showroom_inr)}
                          </p>
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                            {formatINR(car.ex_showroom_inr)}
                          </p>
                        </div>
                      </div>

                      {availColours.length > 0 && (
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <div className="flex -space-x-1">
                            {availColours.slice(0, 6).map((c) => (
                              <ColourSwatchCircle key={c.colour_id} colour={c} size="sm" />
                            ))}
                          </div>
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            {availColours.length} {availColours.length === 1 ? 'colour' : 'colours'}
                          </span>
                          {car.has_matte && (
                            <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white dark:bg-zinc-700">
                              Matte
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-lg bg-zinc-100 p-2 dark:bg-zinc-950">
                          <span className="block text-[10px] text-zinc-500">Mileage</span>
                          <span className="font-bold text-zinc-900 dark:text-white">
                            {car.specs.mileage_display || 'N/A'}
                          </span>
                        </div>
                        <div className="rounded-lg bg-zinc-100 p-2 dark:bg-zinc-950">
                          <span className="block text-[10px] text-zinc-500">Safety</span>
                          <span className="inline-flex items-center gap-0.5 font-bold text-zinc-900 dark:text-white">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                            {car.specs.ncap_rating > 0 ? `${car.specs.ncap_rating}★` : 'N/A'}
                          </span>
                        </div>
                        <div className="rounded-lg bg-zinc-100 p-2 dark:bg-zinc-950">
                          <span className="block text-[10px] text-zinc-500">Power</span>
                          <span className="font-bold text-zinc-900 dark:text-white">
                            {car.specs.power_bhp > 0 ? `${car.specs.power_bhp} bhp` : 'N/A'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 border-t border-zinc-100 p-4 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => toggleCompare(car.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        isCompared
                          ? 'border-red-600 bg-red-600/10 text-red-600 dark:text-red-400'
                          : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Scale className="h-3.5 w-3.5" />
                      {isCompared ? 'Added' : 'Compare'}
                    </button>
                    <Link
                      to={`/tco?carId=${car.id}`}
                      className="inline-flex items-center justify-center rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:border-red-500 dark:border-zinc-700 dark:text-zinc-200"
                      title="Calculate EMI & 5/10-Year Running Cost"
                    >
                      <Calculator className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      to={`/cars/${car.id}`}
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-red-500 dark:hover:text-white"
                    >
                      View Details
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {visibleCount < cars.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="rounded-xl border border-zinc-300 bg-white px-6 py-2.5 text-xs font-bold uppercase tracking-wide text-zinc-800 shadow-sm transition hover:border-red-500 hover:text-red-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                Load More Variants ({visibleCount} of {cars.length} shown)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
