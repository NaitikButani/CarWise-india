/**
 * SECTION 4 FLOWCHART PRESENTATION COMPONENT
 * ==========================================
 * Summary of what this component does:
 * Renders each car strictly following the User's Car Architecture Flowchart:
 *   1. `brands -> models`: `model_year`, `availability_status`, `launch_date`
 *   2. `variants` branch: `engine / motor`, `transmission`, `price`, `specifications`,
 *      `features`, and `compatible_colours`
 *   3. `official_sources` + `data_verification_logs`
 *   4. Supporting modules: `city_on_road_prices`, `fuel_prices`, `ownership_costs`,
 *      and `upcoming_launches` (while `price_history` & `galleries` appear right above).
 */

import {
  BookOpen,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  ExternalLink,
  Fuel,
  GitBranch,
  MapPin,
  Palette,
  Settings2,
  ShieldAlert,
  Tag,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCity } from '../../shared/CityContext';
import { formatShortDate } from '../../shared/DisclaimerFooter';
import { formatINR, formatLakhs } from '../../shared/format';

export default function CarFlowchartView({ flowchart, car }) {
  const { city, cityInfo } = useCity();

  if (!flowchart && !car) return null;

  const brandMeta = flowchart?.brands || { name: car?.brand, segment: car?.body_type };
  const modelNode = flowchart?.models || {};
  const variantNode = modelNode?.variants || {};
  const cityRows = flowchart?.city_on_road_prices || [];
  const ownership = flowchart?.ownership_costs;
  const officialSources = modelNode?.official_sources || car?.official_sources || [];
  const verifLogs = flowchart?.data_verification_logs || [];
  const upcoming = flowchart?.upcoming_launches || [];
  const compatColours = variantNode?.compatible_colours || car?.available_colours || car?.colours || [];

  const fuelUpdated = formatShortDate(cityInfo?.updated_at);

  return (
    <div className="space-y-6">
      {/* FLOWCHART LEVEL 1 & 2: BRANDS -> MODELS -> VARIANT 6-BRANCH OVERVIEW */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-4 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-red-500" />
            <div>
              <h2 className="text-base font-extrabold uppercase tracking-wide text-zinc-900 dark:text-white">
                Car Data Flowchart: {brandMeta.name || car?.brand} → {modelNode.name || car?.model}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {brandMeta.segment ? `${brandMeta.segment} • ` : ''}
                {brandMeta.channel_note || 'Indian Passenger Vehicle Catalog'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              Model Year: {modelNode.model_year || car?.model_year || 2026}
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-700 dark:text-emerald-300">
              {modelNode.availability_status || car?.availability_status}
            </span>
            <span className="rounded-full bg-red-600/15 px-2.5 py-1 text-red-600 dark:text-red-400">
              Launch: {modelNode.launch_date || car?.launch_date || 'On Sale'}
            </span>
          </div>
        </div>

        {/* 6 Variant Nodes: Engine/Motor, Transmission, Price, Specifications, Features, Compatible Colours */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-red-600 dark:text-red-400">
              <Cpu className="h-3.5 w-3.5" /> 1. Engine / Motor
            </div>
            <p className="mt-1.5 text-sm font-bold text-zinc-900 dark:text-white">
              {variantNode.engine_motor?.engine || car?.specs?.engine}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Fuel: {variantNode.engine_motor?.fuel_type || car?.fuel_type}
              {car?.specs?.power_bhp > 0 ? ` • ${car.specs.power_bhp} bhp` : ''}
              {car?.specs?.torque_nm > 0 ? ` • ${car.specs.torque_nm} Nm` : ''}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-red-600 dark:text-red-400">
              <Settings2 className="h-3.5 w-3.5" /> 2. Transmission
            </div>
            <p className="mt-1.5 text-sm font-bold text-zinc-900 dark:text-white">
              {variantNode.transmission?.transmission || car?.specs?.transmission}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Category: {variantNode.transmission?.transmission_type || car?.specs?.transmission_type}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-red-600 dark:text-red-400">
              <Tag className="h-3.5 w-3.5" /> 3. Price (Ex-Showroom)
            </div>
            <p className="mt-1.5 text-sm font-bold text-zinc-900 dark:text-white">
              {car?.ex_showroom_inr > 0
                ? `${formatINR(car.ex_showroom_inr)} (${formatLakhs(car.ex_showroom_inr)})`
                : 'Price TBA (Verify with Dealer)'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {car?.price_min_inr > 0 && car?.price_max_inr > 0
                ? `Model range: ${formatLakhs(car.price_min_inr)} – ${formatLakhs(car.price_max_inr)}`
                : 'Ex-showroom pending official price list'}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-red-600 dark:text-red-400">
              <ClipboardCheck className="h-3.5 w-3.5" /> 4. Specifications
            </div>
            <p className="mt-1.5 text-sm font-bold text-zinc-900 dark:text-white">
              {car?.body_type} • {car?.seating} Seater
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Mileage/Range: {car?.specs?.mileage_display || 'N/A'}
              {car?.specs?.ground_clearance_mm > 0 ? ` • GC ${car.specs.ground_clearance_mm}mm` : ''}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-red-600 dark:text-red-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> 5. Features &amp; Safety
            </div>
            <p className="mt-1.5 text-sm font-bold text-zinc-900 dark:text-white">
              {car?.specs?.airbags > 0 ? `${car.specs.airbags} Airbags` : 'Airbags: N/A'} •{' '}
              {car?.specs?.ncap_rating > 0 ? `${car.specs.ncap_rating}★ NCAP` : 'NCAP: N/A'}
            </p>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {(car?.features_list || []).slice(0, 3).join(', ') || 'Standard Manufacturer Kit'}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-red-600 dark:text-red-400">
              <Palette className="h-3.5 w-3.5" /> 6. Compatible Colours
            </div>
            <p className="mt-1.5 text-sm font-bold text-zinc-900 dark:text-white">
              {compatColours.length > 0 ? `${compatColours.length} Shade Options` : 'Pending Variant Mapping'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {car?.has_dual_tone ? 'Includes Dual-Tone • ' : ''}
              {car?.has_matte ? 'Includes Matte Finish' : 'Mapped per variant below'}
            </p>
          </div>
        </div>
      </div>

      {/* FLOWCHART SUPPORTING MODULES: CITY ON-ROAD PRICES + FUEL PRICES + OWNERSHIP COSTS */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Module A: `city_on_road_prices` */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-zinc-900 dark:text-white">
              <MapPin className="h-4 w-4 text-red-500" />
              City On-Road Price Estimates
            </h3>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              city_on_road_prices
            </span>
          </div>
          {car?.ex_showroom_inr <= 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ex-showroom price is not published yet (<strong>Price TBA</strong>). City-wise RTO &amp;
              on-road breakdown unlocks automatically once official pricing is synced.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                    <th className="py-1.5 pr-2">City</th>
                    <th className="py-1.5 pr-2">Ex-Showroom</th>
                    <th className="py-1.5 pr-2">Est. RTO</th>
                    <th className="py-1.5 pr-2">Insurance</th>
                    <th className="py-1.5">Est. On-Road</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {cityRows.map((row) => (
                    <tr
                      key={row.city}
                      className={row.city === city ? 'bg-red-500/10 font-semibold' : ''}
                    >
                      <td className="py-1.5 pr-2">
                        {row.city} {row.city === city ? '★' : ''}
                      </td>
                      <td className="py-1.5 pr-2">{formatINR(row.ex_showroom_inr)}</td>
                      <td className="py-1.5 pr-2">
                        {formatINR(row.rto_road_tax_inr)} ({row.rto_percent}%)
                      </td>
                      <td className="py-1.5 pr-2">{formatINR(row.insurance_inr)}</td>
                      <td className="py-1.5 font-bold text-red-600 dark:text-red-400">
                        {formatINR(row.total_on_road_inr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Module B: `fuel_prices` + `ownership_costs` */}
        <div className="space-y-6">
          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-zinc-900 dark:text-white">
                <Fuel className="h-4 w-4 text-amber-500" />
                Live Fuel &amp; Energy Rates ({city})
              </h3>
              <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                fuel_prices
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-950">
                <span className="block text-[10px] text-zinc-500">Petrol</span>
                <strong className="text-sm">₹{cityInfo?.petrol_inr || 103.44}/L</strong>
              </div>
              <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-950">
                <span className="block text-[10px] text-zinc-500">Diesel</span>
                <strong className="text-sm">₹{cityInfo?.diesel_inr || 89.97}/L</strong>
              </div>
              <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-950">
                <span className="block text-[10px] text-zinc-500">CNG</span>
                <strong className="text-sm">₹{cityInfo?.cng_inr || 77}/kg</strong>
              </div>
              <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-950">
                <span className="block text-[10px] text-zinc-500">Home EV</span>
                <strong className="text-sm">₹{cityInfo?.electricity_inr || 8.5}/kWh</strong>
              </div>
            </div>
            {fuelUpdated && (
              <p className="mt-2 text-[11px] text-zinc-500">Fuel prices updated on {fuelUpdated}</p>
            )}
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-zinc-900 dark:text-white">
                <Calculator className="h-4 w-4 text-red-500" />
                5 &amp; 10-Year Ownership Snapshot
              </h3>
              <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                ownership_costs
              </span>
            </div>
            {ownership ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-950">
                    <span className="block text-[10px] text-zinc-500">Est. EMI (5 yr)</span>
                    <strong className="text-sm text-zinc-900 dark:text-white">
                      {formatINR(ownership.monthly_emi_inr)}/mo
                    </strong>
                  </div>
                  <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-950">
                    <span className="block text-[10px] text-zinc-500">5-Yr Net TCO</span>
                    <strong className="text-sm text-zinc-900 dark:text-white">
                      {formatLakhs(ownership.final_net_cost_5yr_inr)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-950">
                    <span className="block text-[10px] text-zinc-500">10-Yr Net TCO</span>
                    <strong className="text-sm text-red-600 dark:text-red-400">
                      {formatLakhs(ownership.final_net_cost_10yr_inr)}
                    </strong>
                  </div>
                </div>
                <Link
                  to={`/tco?carId=${car.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 hover:underline dark:text-red-400"
                >
                  Open Full EMI &amp; 10-Year Cost Calculator →
                </Link>
              </div>
            ) : (
              <p className="text-xs text-zinc-500">
                Ownership cost calculations require confirmed ex-showroom pricing (currently TBA).
              </p>
            )}
          </div>
        </div>
      </div>

      {/* FLOWCHART LEVEL 3: OFFICIAL SOURCES, DATA VERIFICATION LOGS & BRAND UPCOMING LAUNCHES */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-zinc-900 dark:text-white">
              <ShieldAlert className="h-4 w-4 text-emerald-500" />
              Verification &amp; Official Sources
            </h3>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              data_verification_logs
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <p className="text-zinc-700 dark:text-zinc-300">
              <strong>Status:</strong>{' '}
              {verifLogs[0]?.verification_status || car?.verification_status}
            </p>
            <p className="text-zinc-500 dark:text-zinc-400">
              <strong>Last Checked:</strong> {verifLogs[0]?.last_checked || car?.last_checked || '2026-12-17'}
              {(verifLogs[0]?.discovery_source) && ` • Source: ${verifLogs[0].discovery_source}`}
            </p>
            {(verifLogs[0]?.notes || car?.verification_notes) && (
              <p className="rounded-xl bg-zinc-50 p-2.5 text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
                {verifLogs[0]?.notes || car?.verification_notes}
              </p>
            )}

            {officialSources.length > 0 && (
              <div className="pt-2">
                <span className="flex items-center gap-1 font-bold uppercase text-zinc-500">
                  <BookOpen className="h-3.5 w-3.5" /> Official &amp; Discovery Sources
                </span>
                <ul className="mt-1.5 space-y-1">
                  {officialSources.map((src, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-bold dark:bg-zinc-800">
                        {src.source_id || 'SRC'}
                      </span>
                      {src.url ? (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline dark:text-red-400"
                        >
                          {src.source_name || src.url}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span>{src.source_name}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-zinc-900 dark:text-white">
              <CalendarClock className="h-4 w-4 text-amber-500" />
              Upcoming Launches ({car?.brand})
            </h3>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              upcoming_launches
            </span>
          </div>

          {upcoming.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No pending upcoming watchlist entries for {car?.brand} in the 2026–2027 snapshot.
            </p>
          ) : (
            <div className="space-y-2.5">
              {upcoming.map((u) => (
                <div
                  key={u.launch_id}
                  className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={u.linked_car_id ? `/cars/${u.linked_car_id}` : '#'}
                      className="font-bold text-zinc-900 hover:text-red-500 dark:text-white"
                    >
                      {u.brand} {u.model_name} ({u.expected_timing})
                    </Link>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        u.confirmed
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {u.publication_badge}
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-600 dark:text-zinc-400">{u.evidence}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
