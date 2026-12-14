/**
 * SHARED SPORTY NAVIGATION BAR WITH LIVE AUTOCOMPLETE SEARCH
 * Includes:
 * - Sporty CARWISE branding
 * - Live Search Bar (always visible on sm+ screens and mobile drawer) that
 *   queries GET /api/cars?search=... as you type to show instant car matches
 * - Direct links: Home, Cars, Compare, TCO & EMI, Petrol vs EV, Admin
 * - Dark & White Theme Toggle button
 */

import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Building2, Gauge, MapPin, Menu, Moon, Scale, Search, Shield, Sparkles, Sun, X } from 'lucide-react';
import { api } from './api';
import CarImage from './CarImage';
import { useCity } from './CityContext';
import { formatLakhs } from './format';
import { useCompare } from './CompareContext';
import { useTheme } from './ThemeContext';

const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/buy', label: 'Cars' },
  { to: '/compare', label: 'Compare', icon: Scale },
  { to: '/tco', label: 'TCO & EMI' },
  { to: '/petrol-vs-ev', label: 'Petrol vs EV' },
  { to: '/admin', label: 'Admin', icon: Shield },
];

const EMPTY_SUGGESTIONS = { query: '', corrected_query: null, brands: [], cars: [] };

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState(EMPTY_SUGGESTIONS);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchBoxRef = useRef(null);

  const { selectedIds } = useCompare();
  const { city, setCity, cities } = useCity();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Fuzzy autocomplete + typo autocorrect against FastAPI GET /api/cars/suggest
  useEffect(() => {
    const q = searchTerm.trim();
    if (!q) {
      setSuggestions(EMPTY_SUGGESTIONS);
      return;
    }
    const timer = setTimeout(() => {
      api
        .suggestCars(q)
        .then((res) => setSuggestions(res || EMPTY_SUGGESTIONS))
        .catch(() => setSuggestions(EMPTY_SUGGESTIONS));
    }, 150);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Close autocomplete dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    const targetQuery = suggestions.corrected_query || trimmed;
    setShowDropdown(false);
    setMobileOpen(false);
    navigate(targetQuery ? `/buy?search=${encodeURIComponent(targetQuery)}` : '/buy');
  };

  const selectBrand = (brandName) => {
    setShowDropdown(false);
    setMobileOpen(false);
    setSearchTerm(brandName);
    navigate(`/buy?brand=${encodeURIComponent(brandName)}`);
  };

  const applyAutocorrect = (corrected) => {
    setSearchTerm(corrected);
    setShowDropdown(true);
  };

  const hasMatches = suggestions.brands.length > 0 || suggestions.cars.length > 0;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        {/* Sporty Brand Logo */}
        <Link to="/" className="flex shrink-0 items-center gap-2 font-extrabold tracking-tight">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-red-600 to-orange-500 text-white shadow-sm shadow-red-600/30">
            <Gauge className="h-5 w-5" />
          </span>
          <div className="leading-none">
            <span className="text-base text-zinc-900 dark:text-white sm:text-lg">CAR</span>
            <span className="text-base text-red-600 dark:text-red-500 sm:text-lg">WISE</span>
          </div>
        </Link>

        {/* Live Search Bar with Fuzzy Autocorrect + Brand/Car Dropdown (visible on sm+ screens) */}
        <div ref={searchBoxRef} className="relative hidden max-w-sm flex-1 sm:block">
          <form onSubmit={handleSearchSubmit}>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchTerm}
              onFocus={() => setShowDropdown(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setShowDropdown(false);
              }}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShowDropdown(true);
              }}
              placeholder="Search BMW, Audi, Swift, Creta..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-100 py-1.5 pl-9 pr-7 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-red-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:bg-zinc-900"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSuggestions(EMPTY_SUGGESTIONS);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          {/* Instant Dropdown Results: Autocorrect + Brands + Car Models */}
          {showDropdown && searchTerm.trim() && (
            <div className="absolute left-0 right-0 top-full mt-1.5 max-h-[75vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              {suggestions.corrected_query && (
                <div className="flex items-center justify-between border-b border-zinc-100 bg-amber-500/10 px-3 py-2 text-xs dark:border-zinc-800">
                  <span className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    Showing suggestions for{' '}
                    <strong className="font-bold">{suggestions.corrected_query}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => applyAutocorrect(suggestions.corrected_query)}
                    className="rounded-lg bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-500/30 dark:text-amber-200"
                  >
                    Use word
                  </button>
                </div>
              )}

              {!hasMatches ? (
                <div className="px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                  No match for &ldquo;{searchTerm}&rdquo;. Press Enter to browse all cars.
                </div>
              ) : (
                <>
                  {suggestions.brands.length > 0 && (
                    <div className="border-b border-zinc-100 p-2.5 dark:border-zinc-800">
                      <p className="mb-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                        Matching Brands
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.brands.map((b) => (
                          <button
                            key={b.brand}
                            type="button"
                            onClick={() => selectBrand(b.brand)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-bold text-zinc-800 transition hover:border-red-500 hover:text-red-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                          >
                            <Building2 className="h-3.5 w-3.5 text-red-500" />
                            {b.brand}
                            <span className="text-[10px] font-normal text-zinc-500">
                              ({b.model_count} models)
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {suggestions.cars.length > 0 && (
                    <div>
                      <p className="px-3.5 pt-2 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                        Car Models
                      </p>
                      {suggestions.cars.map((car) => (
                        <Link
                          key={car.id}
                          to={`/cars/${car.id}`}
                          onClick={() => setShowDropdown(false)}
                          className="flex items-center gap-3 px-3 py-2 transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
                            <CarImage
                              src={car.image_url}
                              alt={`${car.brand} ${car.model}`}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                              {car.brand} {car.model}
                            </p>
                            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                              {car.variant_count} variants • {car.fuel_type}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-extrabold text-red-600 dark:text-red-400">
                            {formatLakhs(car.price_min_inr)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="w-full border-t border-zinc-100 bg-zinc-50 px-3 py-2 text-center text-xs font-bold text-red-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-red-400"
                  >
                    View all results for &ldquo;{suggestions.corrected_query || searchTerm}&rdquo; →
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Desktop Links + Theme Switch */}
        <div className="hidden items-center gap-1 lg:flex">
          <nav className="flex items-center gap-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `rounded-lg px-2.5 py-2 text-xs font-semibold uppercase tracking-wide transition ${
                      isActive
                        ? 'bg-red-600 text-white shadow-sm shadow-red-600/25'
                        : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
                    }`
                  }
                >
                  <span className="inline-flex items-center gap-1">
                    {Icon && <Icon className="h-3.5 w-3.5" />}
                    {item.label}
                    {item.label === 'Compare' && selectedIds.length > 0 && (
                      <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {selectedIds.length}
                      </span>
                    )}
                  </span>
                </NavLink>
              );
            })}
          </nav>

          {/* City Selector (controls on-road estimate + fuel rates) */}
          <label
            className="ml-1 inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            title="Pick Indian city for estimated on-road prices & fuel rates"
          >
            <MapPin className="h-3.5 w-3.5 text-red-500" />
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="bg-transparent text-xs font-semibold focus:outline-none"
              aria-label="Select City"
            >
              {cities.map((c) => (
                <option key={c.city} value={c.city} className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-white">
                  {c.city}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={toggleTheme}
            className="ml-2 inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-100 px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition hover:border-red-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            title="Switch between Dark and White theme"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                <span>White</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-zinc-700" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>

        {/* Mobile / Tablet Controls */}
        <div className="flex items-center gap-1.5 lg:hidden">
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-label="Select City"
            className="rounded-lg border border-zinc-200 bg-zinc-100 px-2 py-1.5 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {cities.map((c) => (
              <option key={c.city} value={c.city}>
                {c.city}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg border border-zinc-200 p-2 text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
            aria-label="Toggle Dark or White theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="rounded-lg p-2 text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="space-y-3 border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950 lg:hidden">
          <form onSubmit={handleSearchSubmit}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search BMW, Audi, Swift, Creta..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-100 py-2 pl-9 pr-3 text-sm text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            {searchTerm.trim() && hasMatches && (
              <div className="mt-2 space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                {suggestions.corrected_query && (
                  <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                    Did you mean <strong>{suggestions.corrected_query}</strong>?
                  </p>
                )}
                {suggestions.brands.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.brands.map((b) => (
                      <button
                        key={b.brand}
                        type="button"
                        onClick={() => selectBrand(b.brand)}
                        className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                      >
                        {b.brand} ({b.model_count})
                      </button>
                    ))}
                  </div>
                )}
                {suggestions.cars.slice(0, 4).map((car) => (
                  <Link
                    key={car.id}
                    to={`/cars/${car.id}`}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
                  >
                    <span>
                      {car.brand} {car.model}
                    </span>
                    <span className="font-bold text-red-500">{formatLakhs(car.price_min_inr)}</span>
                  </Link>
                ))}
              </div>
            )}
          </form>
          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-semibold ${
                    isActive
                      ? 'bg-red-600 text-white'
                      : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                  }`
                }
              >
                {item.label}
                {item.label === 'Compare' && selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
