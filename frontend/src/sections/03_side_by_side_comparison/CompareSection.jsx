/**
 * SECTION 3: DETAILED SIDE-BY-SIDE COMPARISON (2-4 CARS)
 * Summarizes:
 * - User picks 2-4 Indian or Global cars and adjusts annual km (default 12,000)
 *   + fuel prices + EV home/public charging split.
 * - Renders:
 *   1. Visual Bar Chart comparing 5-Year and 10-Year Total Cost of Ownership
 *   2. 8 Grouped Technical Specification Sections (highlighting differences and
 *      marking any unavailable value strictly as "N/A")
 *   3. Clear assumptions note
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Trash2 } from 'lucide-react';
import AvailableColoursSection, { ColourSwatchCircle } from '../../shared/AvailableColoursSection';
import CarGalleryCarousel from '../../shared/CarGalleryCarousel';
import { useCity } from '../../shared/CityContext';
import { formatShortDate } from '../../shared/DisclaimerFooter';
import { api } from '../../shared/api';
import { useCompare } from '../../shared/CompareContext';
import { formatINR, formatLakhs, formatSpec } from '../../shared/format';

// 8 grouped comparison spec sections matching Car.detailed_specs
const SPEC_GROUPS = [
  {
    title: '1. Dimensions & Capacity',
    rows: [
      { label: 'Length', get: (c) => formatSpec(c.detailed_specs?.dimensions?.length_mm, 'mm') },
      { label: 'Width', get: (c) => formatSpec(c.detailed_specs?.dimensions?.width_mm, 'mm') },
      { label: 'Height', get: (c) => formatSpec(c.detailed_specs?.dimensions?.height_mm, 'mm') },
      { label: 'Wheelbase', get: (c) => formatSpec(c.detailed_specs?.dimensions?.wheelbase_mm, 'mm') },
      { label: 'Ground Clearance', highlightKey: 'ground_clearance_mm', get: (c) => formatSpec(c.detailed_specs?.dimensions?.ground_clearance_mm ?? c.specs.ground_clearance_mm, 'mm') },
      { label: 'Boot Space', highlightKey: 'boot_space_litres', get: (c) => formatSpec(c.detailed_specs?.dimensions?.boot_space_litres ?? c.specs.boot_space_litres, 'L') },
      { label: 'Fuel Tank / Battery', get: (c) => formatSpec(c.detailed_specs?.dimensions?.fuel_tank_or_battery) },
    ],
  },
  {
    title: '2. Engine & Performance',
    rows: [
      { label: 'Engine / Motor', get: (c) => formatSpec(c.detailed_specs?.performance?.engine ?? c.specs.engine) },
      { label: 'Displacement', get: (c) => formatSpec(c.detailed_specs?.performance?.displacement_cc, 'cc') },
      { label: 'Max Power', highlightKey: 'power_bhp', get: (c) => formatSpec(c.detailed_specs?.performance?.power_bhp ?? c.specs.power_bhp, 'bhp') },
      { label: 'Max Torque', highlightKey: 'torque_nm', get: (c) => formatSpec(c.detailed_specs?.performance?.torque_nm ?? c.specs.torque_nm, 'Nm') },
      { label: 'Transmission', get: (c) => formatSpec(c.detailed_specs?.performance?.transmission ?? c.specs.transmission) },
      { label: '0–100 km/h', get: (c) => formatSpec(c.detailed_specs?.performance?.zero_to_100_sec, 'sec') },
      { label: 'Top Speed', get: (c) => formatSpec(c.detailed_specs?.performance?.top_speed_kmph, 'km/h') },
    ],
  },
  {
    title: '3. Efficiency & Charging',
    rows: [
      { label: 'Claimed Mileage', highlightKey: 'mileage_numeric', get: (c) => formatSpec(c.detailed_specs?.efficiency?.claimed_mileage) },
      { label: 'Real-World Mileage', get: (c) => formatSpec(c.detailed_specs?.efficiency?.real_world_mileage) },
      { label: 'EV Claimed Range', get: (c) => formatSpec(c.detailed_specs?.efficiency?.ev_range_claimed_km, 'km') },
      { label: 'EV Real-World Range', get: (c) => formatSpec(c.detailed_specs?.efficiency?.ev_range_real_world_km, 'km') },
      { label: 'AC Charging Time', get: (c) => formatSpec(c.detailed_specs?.efficiency?.charging_time_ac) },
      { label: 'DC Fast Charging', get: (c) => formatSpec(c.detailed_specs?.efficiency?.charging_time_dc) },
    ],
  },
  {
    title: '4. Comfort & Convenience',
    rows: [
      { label: 'Ventilated Seats', get: (c) => formatSpec(c.detailed_specs?.comfort?.ventilated_seats) },
      { label: 'Heated Seats', get: (c) => formatSpec(c.detailed_specs?.comfort?.heated_seats) },
      { label: 'Seat Material', get: (c) => formatSpec(c.detailed_specs?.comfort?.seat_material) },
      { label: 'Power Seats', get: (c) => formatSpec(c.detailed_specs?.comfort?.power_adjustable_seats) },
      { label: 'Sunroof Type', get: (c) => formatSpec(c.detailed_specs?.comfort?.sunroof_type) },
      { label: 'Climate Control', get: (c) => formatSpec(c.detailed_specs?.comfort?.climate_control_zones) },
      { label: 'Rear AC Vents', get: (c) => formatSpec(c.detailed_specs?.comfort?.rear_ac_vents) },
    ],
  },
  {
    title: '5. Infotainment & Audio',
    rows: [
      { label: 'Screen Size', get: (c) => formatSpec(c.detailed_specs?.infotainment?.screen_size) },
      { label: 'CarPlay / Android Auto', get: (c) => formatSpec(c.detailed_specs?.infotainment?.android_auto_apple_carplay) },
      { label: 'Speaker Count', get: (c) => formatSpec(c.detailed_specs?.infotainment?.speaker_count, 'Speakers') },
      { label: 'Audio Brand', get: (c) => formatSpec(c.detailed_specs?.infotainment?.audio_brand) },
      { label: 'Subwoofer', get: (c) => formatSpec(c.detailed_specs?.infotainment?.subwoofer) },
      { label: 'Amplifier', get: (c) => formatSpec(c.detailed_specs?.infotainment?.amplifier) },
    ],
  },
  {
    title: '6. Wheels & Tyres',
    rows: [
      { label: 'Tyre Size', get: (c) => formatSpec(c.detailed_specs?.wheels?.tyre_size) },
      { label: 'Wheel Type', get: (c) => formatSpec(c.detailed_specs?.wheels?.wheel_type) },
      { label: 'Spare Wheel', get: (c) => formatSpec(c.detailed_specs?.wheels?.spare_wheel_type) },
    ],
  },
  {
    title: '7. Safety & Driver Assistance',
    rows: [
      { label: 'Airbags', get: (c) => formatSpec(c.detailed_specs?.safety?.airbags ?? c.specs.airbags) },
      { label: 'NCAP Rating', highlightKey: 'safety', get: (c) => `${c.specs.ncap_rating}★ (${c.specs.ncap_body})` },
      { label: 'ADAS Features', get: (c) => formatSpec(c.detailed_specs?.safety?.adas_features) },
      { label: 'ABS with EBD', get: (c) => formatSpec(c.detailed_specs?.safety?.abs_ebd) },
      { label: 'ESC', get: (c) => formatSpec(c.detailed_specs?.safety?.esc) },
      { label: '360° Camera', get: (c) => formatSpec(c.detailed_specs?.safety?.camera_360) },
    ],
  },
  {
    title: '8. Warranty & Service',
    rows: [
      { label: 'Standard Warranty', get: (c) => formatSpec(c.detailed_specs?.warranty?.warranty) },
      { label: 'Battery Warranty', get: (c) => formatSpec(c.detailed_specs?.warranty?.battery_warranty) },
      { label: 'Service Interval', get: (c) => formatSpec(c.detailed_specs?.warranty?.service_interval) },
      { label: 'Reliability Score', highlightKey: 'reliability', get: (c) => `${c.scores.reliability}/10` },
    ],
  },
];

export default function CompareSection() {
  const { selectedIds, setSelectedIds, toggleCompare } = useCompare();
  const { city, cityInfo } = useCity();
  const [allCars, setAllCars] = useState([]);
  const [horizon, setHorizon] = useState('10yr');
  const [params, setParams] = useState({
    annual_km: 12000,
    petrol_price_inr: cityInfo?.petrol_inr || 105,
    diesel_price_inr: cityInfo?.diesel_inr || 92,
    cng_price_inr: cityInfo?.cng_inr || 80,
    electricity_rate_inr: cityInfo?.electricity_inr || 8,
    ev_home_charge_percent: 80,
    ev_public_tariff_inr: 18,
  });

  useEffect(() => {
    if (!cityInfo) return;
    setParams((prev) => ({
      ...prev,
      petrol_price_inr: cityInfo.petrol_inr,
      diesel_price_inr: cityInfo.diesel_inr,
      cng_price_inr: cityInfo.cng_inr,
      electricity_rate_inr: cityInfo.electricity_inr,
    }));
  }, [cityInfo]);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .listCars()
      .then((cars) => {
        setAllCars(cars);
        if (selectedIds.length === 0 && cars.length >= 2) {
          const priced = cars.filter((c) => c.ex_showroom_inr > 0);
          const pick = priced.length >= 2 ? priced : cars;
          setSelectedIds([pick[0].id, pick[1].id]);
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (selectedIds.length < 2) {
      setComparison(null);
      return;
    }
    setLoading(true);
    setError('');
    api
      .compareCars({ car_ids: selectedIds, ...params })
      .then((data) => setComparison(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [selectedIds, params]);

  const handleAddCar = (carId) => {
    if (!carId || selectedIds.includes(carId) || selectedIds.length >= 4) return;
    setSelectedIds([...selectedIds, carId]);
  };

  // Detect whether a row differs across compared cars so differences stand out cleanly
  const rowHasDifference = (row) => {
    if (!comparison || comparison.cars.length < 2) return false;
    const vals = comparison.cars.map((c) => row.get(c));
    return new Set(vals).size > 1;
  };

  const maxChartCost = comparison
    ? Math.max(
      ...comparison.cars.map((c) => {
        const tco = comparison.tco_by_id[c.id];
        return horizon === '5yr' ? tco.final_net_cost_5yr_inr : tco.final_net_cost_10yr_inr;
      }),
      1
    )
    : 1;

  return (
    <section className="space-y-6">
      {/* Header + Add Cars + Running Cost Parameters */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white">
              Detailed Side-by-Side Comparison
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Compare 2–4 cars across 8 grouped spec sections, differences highlighted, plus 5-year
              &amp; 10-year ownership cost charts.
              {formatShortDate(cityInfo?.updated_at) && (
                <span className="ml-2 inline-block rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {city} fuel prices updated on {formatShortDate(cityInfo.updated_at)}
                </span>
              )}
            </p>
          </div>

          {selectedIds.length < 4 && allCars.length > 0 && (
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-red-500" />
              <select
                defaultValue=""
                onChange={(e) => {
                  handleAddCar(e.target.value);
                  e.target.value = '';
                }}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-red-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                <option value="" disabled>
                  + Add car ({selectedIds.length}/4)
                </option>
                {allCars
                  .filter((c) => !selectedIds.includes(c.id))
                  .map((car) => (
                    <option key={car.id} value={car.id}>
                      {car.brand} {car.model} ({car.fuel_type} • {formatLakhs(car.ex_showroom_inr)})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Running Cost Inputs */}
        <div className="mt-5 grid gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800 sm:grid-cols-3 lg:grid-cols-6">
          <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <span className="font-bold text-zinc-500">Km / Year</span>
            <input
              type="number"
              step="1000"
              value={params.annual_km}
              onChange={(e) => setParams((p) => ({ ...p, annual_km: Number(e.target.value) || 12000 }))}
              className="mt-1 w-full rounded border border-zinc-200 bg-white px-2 py-1 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>
          <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <span className="font-bold text-zinc-500">Petrol (₹/L)</span>
            <input
              type="number"
              value={params.petrol_price_inr}
              onChange={(e) => setParams((p) => ({ ...p, petrol_price_inr: Number(e.target.value) || 105 }))}
              className="mt-1 w-full rounded border border-zinc-200 bg-white px-2 py-1 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>
          <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <span className="font-bold text-zinc-500">Diesel (₹/L)</span>
            <input
              type="number"
              value={params.diesel_price_inr}
              onChange={(e) => setParams((p) => ({ ...p, diesel_price_inr: Number(e.target.value) || 92 }))}
              className="mt-1 w-full rounded border border-zinc-200 bg-white px-2 py-1 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>
          <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <span className="font-bold text-zinc-500">CNG (₹/kg)</span>
            <input
              type="number"
              value={params.cng_price_inr}
              onChange={(e) => setParams((p) => ({ ...p, cng_price_inr: Number(e.target.value) || 80 }))}
              className="mt-1 w-full rounded border border-zinc-200 bg-white px-2 py-1 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>
          <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <span className="font-bold text-zinc-500">Home EV (₹/kWh)</span>
            <input
              type="number"
              value={params.electricity_rate_inr}
              onChange={(e) => setParams((p) => ({ ...p, electricity_rate_inr: Number(e.target.value) || 8 }))}
              className="mt-1 w-full rounded border border-zinc-200 bg-white px-2 py-1 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>
          <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex justify-between font-bold text-zinc-500">
              <span>Home EV %</span>
              <span className="text-red-500">{params.ev_home_charge_percent}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="10"
              value={params.ev_home_charge_percent}
              onChange={(e) =>
                setParams((p) => ({ ...p, ev_home_charge_percent: Number(e.target.value) }))
              }
              className="mt-3 w-full accent-red-600"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {selectedIds.length < 2 && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Select at least <strong>2 cars</strong> above to compare.
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
          Calculating 5-year &amp; 10-year comparison...
        </div>
      )}

      {comparison && !loading && (
        <>
          {/* 5-Year & 10-Year Total Cost Chart */}
          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-zinc-900 dark:text-white">
                  5-Year vs 10-Year Total Ownership Cost Chart
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Compares Capital Cost + Running Cost (Fuel/Energy + Insurance + Service) − Resale
                  at {params.annual_km.toLocaleString('en-IN')} km/year.
                </p>
              </div>
              <div className="flex rounded-xl border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-700 dark:bg-zinc-950">
                {['5yr', '10yr'].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHorizon(h)}
                    className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${horizon === h
                      ? 'bg-red-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-300'
                      }`}
                  >
                    {h === '5yr' ? '5 Years' : '10 Years'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {comparison.cars.map((car) => {
                const tco = comparison.tco_by_id[car.id];
                const netCost =
                  horizon === '5yr' ? tco.final_net_cost_5yr_inr : tco.final_net_cost_10yr_inr;
                const runCost =
                  horizon === '5yr' ? tco.five_year_running_cost_inr : tco.ten_year_running_cost_inr;
                const widthPct = Math.max(8, Math.round((netCost / maxChartCost) * 100));
                const isLowest =
                  (horizon === '5yr'
                    ? comparison.best_highlights.tco_5yr_net_inr
                    : comparison.best_highlights.tco_10yr_net_inr) === car.id;

                return (
                  <div key={car.id} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-bold text-zinc-900 dark:text-white">
                        {car.brand} {car.model} ({car.fuel_type})
                        {isLowest && (
                          <span className="ml-2 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            Lowest {horizon === '5yr' ? '5-Yr' : '10-Yr'} Cost
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-zinc-600 dark:text-zinc-400">
                        Running: <strong>{formatINR(runCost)}</strong> • Net TCO:{' '}
                        <strong className="text-red-600 dark:text-red-400">
                          {formatINR(netCost)} ({formatLakhs(netCost)})
                        </strong>
                      </span>
                    </div>
                    <div className="h-4 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${isLowest
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                          : 'bg-gradient-to-r from-red-600 to-orange-500'
                          }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 8-Group Detailed Comparison Table */}
          <div className="overflow-x-auto rounded-3xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                  <th className="w-52 p-4 text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                    Specification
                  </th>
                  {comparison.cars.map((car) => (
                    <th key={car.id} className="p-4 align-top">
                      <div className="space-y-2">
                        <div className="overflow-hidden rounded-xl">
                          <CarGalleryCarousel
                            car={car}
                            variant="card"
                            heightClass="h-28"
                          />
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/cars/${car.id}`}
                              className="text-base font-bold text-zinc-900 hover:text-red-500 dark:text-white"
                            >
                              {car.brand} {car.model}
                            </Link>
                            <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                              {car.variant} • {car.fuel_type}
                            </p>
                            {!car.sold_in_india && (
                              <span className="mt-1 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                                Not sold in India – converted price
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleCompare(car.id)}
                            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-200 hover:text-rose-500 dark:hover:bg-zinc-800"
                            title="Remove"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {/* Colours Row (Swatches + Count + Highlight Cars Offering Matte Paint) */}
                <tr>
                  <td className="p-4 font-semibold text-zinc-700 dark:text-zinc-300">
                    Colours
                  </td>
                  {comparison.cars.map((car) => {
                    const avail = car.available_colours || car.colours || [];
                    const matteCount = avail.filter((c) => c.finish === 'matte').length;
                    const offersMatte = Boolean(car.has_matte || matteCount > 0);
                    return (
                      <td
                        key={car.id}
                        className={`p-4 align-top ${offersMatte ? 'bg-emerald-500/15' : ''
                          }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
                            <span>{avail.length} {avail.length === 1 ? 'colour' : 'colours'}</span>
                            {offersMatte && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                <Check className="h-3 w-3" /> Matte Paint
                              </span>
                            )}
                          </div>
                          {avail.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {avail.map((col) => (
                                <ColourSwatchCircle key={col.colour_id} colour={col} size="sm" />
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400">N/A</span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Pricing & Ownership Summary Rows */}
                <tr>
                  <td className="p-4 font-semibold text-zinc-700 dark:text-zinc-300">
                    Ex-Showroom / Converted Price
                  </td>
                  {comparison.cars.map((car) => {
                    const isBest = comparison.best_highlights.ex_showroom_inr === car.id;
                    return (
                      <td
                        key={car.id}
                        className={`p-4 ${isBest ? 'bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-400' : ''
                          }`}
                      >
                        {car.ex_showroom_inr > 0
                          ? `${formatINR(car.ex_showroom_inr)} (${formatLakhs(car.ex_showroom_inr)})`
                          : 'Price TBA'}
                        {isBest && (
                          <span className="ml-2 inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">
                            <Check className="h-3 w-3" /> Lowest
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-zinc-700 dark:text-zinc-300">
                    Approx. On-Road Price
                  </td>
                  {comparison.cars.map((car) => (
                    <td key={car.id} className="p-4 text-zinc-800 dark:text-zinc-200">
                      {car.on_road_estimate_inr > 0
                        ? `${formatINR(car.on_road_estimate_inr)} (${formatLakhs(car.on_road_estimate_inr)})`
                        : 'Price TBA'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-zinc-700 dark:text-zinc-300">
                    5-Year Net Ownership Cost
                  </td>
                  {comparison.cars.map((car) => {
                    const tco = comparison.tco_by_id[car.id];
                    const isBest = comparison.best_highlights.tco_5yr_net_inr === car.id;
                    return (
                      <td
                        key={car.id}
                        className={`p-4 ${isBest ? 'bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-400' : ''
                          }`}
                      >
                        <div>{formatINR(tco.final_net_cost_5yr_inr)}</div>
                        <div className="text-xs font-normal text-zinc-500">
                          Running: {formatINR(tco.five_year_running_cost_inr)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-zinc-700 dark:text-zinc-300">
                    10-Year Net Ownership Cost
                  </td>
                  {comparison.cars.map((car) => {
                    const tco = comparison.tco_by_id[car.id];
                    const isBest = comparison.best_highlights.tco_10yr_net_inr === car.id;
                    return (
                      <td
                        key={car.id}
                        className={`p-4 ${isBest ? 'bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-400' : ''
                          }`}
                      >
                        <div>{formatINR(tco.final_net_cost_10yr_inr)}</div>
                        <div className="text-xs font-normal text-zinc-500">
                          Running: {formatINR(tco.ten_year_running_cost_inr)} • ₹{tco.cost_per_km_inr}/km
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* 8 Grouped Spec Sections */}
                {SPEC_GROUPS.map((group) => (
                  <>
                    <tr key={group.title} className="bg-zinc-100/80 dark:bg-zinc-950">
                      <td
                        colSpan={comparison.cars.length + 1}
                        className="px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-red-600 dark:text-red-400"
                      >
                        {group.title}
                      </td>
                    </tr>
                    {group.rows.map((row) => {
                      const differs = rowHasDifference(row);
                      return (
                        <tr
                          key={`${group.title}-${row.label}`}
                          className={differs ? 'bg-amber-500/[0.04]' : ''}
                        >
                          <td className="p-3.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                            {row.label}
                            {differs && (
                              <span className="ml-1.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-700 dark:text-amber-300">
                                Diff
                              </span>
                            )}
                          </td>
                          {comparison.cars.map((car) => {
                            const val = row.get(car);
                            const isBest =
                              row.highlightKey && comparison.best_highlights[row.highlightKey] === car.id;
                            return (
                              <td
                                key={car.id}
                                className={`p-3.5 text-xs ${isBest
                                  ? 'bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-400'
                                  : val === 'N/A'
                                    ? 'text-zinc-400 dark:text-zinc-500'
                                    : 'text-zinc-800 dark:text-zinc-200'
                                  }`}
                              >
                                {val}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </>
                ))}
              </tbody>
            </table>
          </div>

          {/* Detailed Available Colours Breakdown for Each Compared Car */}
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-zinc-900 dark:text-white">
              Available Colours by Compared Variant
            </h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {comparison.cars.map((car) => (
                <AvailableColoursSection
                  key={car.id}
                  compact
                  colours={car.available_colours || car.colours || []}
                  variantName={`${car.brand} ${car.model} — ${car.variant}`}
                />
              ))}
            </div>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            <strong>Assumptions:</strong> {comparison.tco_by_id[comparison.cars[0].id]?.assumptions_note}
          </p>
        </>
      )}
    </section>
  );
}
