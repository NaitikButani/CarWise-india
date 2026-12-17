/**
 * SECTION 4: CAR DETAILS PAGE (8 GROUPED SPECS + LIVE VARIANT & AVAILABLE COLOURS)
 * Displays exact matched car photo (unchanged when inspecting colours), INR pricing,
 * live Variant switcher (dynamically updates specs, price & available colours via
 * `available_in_variants`), Reliability scorecard, all detailed specs (N/A if unknown),
 * "Available in these colours" section, and Pros & Cons.
 */

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calculator, CheckCircle2, Scale, ShieldCheck, ThumbsDown, ThumbsUp, TrendingDown, TrendingUp } from 'lucide-react';
import AvailableColoursSection from '../../shared/AvailableColoursSection';
import CarGalleryCarousel from '../../shared/CarGalleryCarousel';
import { useCity } from '../../shared/CityContext';
import { formatShortDate } from '../../shared/DisclaimerFooter';
import { api } from '../../shared/api';
import { useCompare } from '../../shared/CompareContext';
import { formatINR, formatLakhs, formatSpec } from '../../shared/format';
import CarFlowchartView from './CarFlowchartView';
import PriceHistoryChart from './PriceHistoryChart';

export default function CarDetailsSection() {
  const { carId } = useParams();
  const navigate = useNavigate();
  const { selectedIds, toggleCompare } = useCompare();
  const { city, cities, setCity, estimateOnRoad } = useCity();
  const [car, setCar] = useState(null);
  const [modelVariants, setModelVariants] = useState([]);
  const [flowchart, setFlowchart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setFlowchart(null);
    Promise.all([
      api.getCarDetails(carId),
      api.getModelVariants(carId).catch(() => []),
      api.getCarFlowchart(carId).catch(() => null),
    ])
      .then(([carData, variantsData, flowchartData]) => {
        setCar(carData);
        setModelVariants(variantsData);
        setFlowchart(flowchartData);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [carId]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
        Loading car details...
      </div>
    );
  }

  if (error || !car) {
    return (
      <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-700 dark:text-rose-200">
        {error || 'Car not found.'}
      </div>
    );
  }

  const isCompared = selectedIds.includes(car.id);
  const hasPrice = Number(car.ex_showroom_inr) > 0;
  const cityOnRoadEstimate = hasPrice
    ? (estimateOnRoad(car.ex_showroom_inr) || car.on_road_estimate_inr)
    : 0;
  const onRoadChargesEstimate = hasPrice ? Math.max(cityOnRoadEstimate - car.ex_showroom_inr, 0) : 0;
  const priceUpdatedText = formatShortDate(car.price_updated_at);
  const recentDelta = car.recent_price_change_inr;
  const ds = car.detailed_specs || {};

  const scoreBars = [
    { label: 'Reliability Rating', value: car.scores.reliability },
    { label: 'Safety Score', value: car.scores.safety },
    { label: 'Features Score', value: car.scores.features },
    { label: 'Space & Comfort', value: car.scores.space },
  ];

  const groupedSpecs = [
    {
      title: 'Dimensions & Capacity',
      items: [
        ['Length × Width × Height', ds.dimensions?.length_mm ? `${ds.dimensions.length_mm} × ${ds.dimensions.width_mm} × ${ds.dimensions.height_mm} mm` : 'N/A'],
        ['Wheelbase', formatSpec(ds.dimensions?.wheelbase_mm, 'mm')],
        ['Ground Clearance', formatSpec(ds.dimensions?.ground_clearance_mm ?? car.specs.ground_clearance_mm, 'mm')],
        ['Boot Space', formatSpec(ds.dimensions?.boot_space_litres ?? car.specs.boot_space_litres, 'Litres')],
        ['Fuel Tank / Battery', formatSpec(ds.dimensions?.fuel_tank_or_battery)],
      ],
    },
    {
      title: 'Engine & Performance',
      items: [
        ['Engine / Motor', formatSpec(ds.performance?.engine ?? car.specs.engine)],
        ['Displacement', formatSpec(ds.performance?.displacement_cc, 'cc')],
        ['Power', formatSpec(ds.performance?.power_bhp ?? car.specs.power_bhp, 'bhp')],
        ['Torque', formatSpec(ds.performance?.torque_nm ?? car.specs.torque_nm, 'Nm')],
        ['Transmission', formatSpec(ds.performance?.transmission ?? car.specs.transmission)],
        ['0–100 km/h', formatSpec(ds.performance?.zero_to_100_sec, 'sec')],
        ['Top Speed', formatSpec(ds.performance?.top_speed_kmph, 'km/h')],
      ],
    },
    {
      title: 'Efficiency & Charging',
      items: [
        ['Claimed Mileage', formatSpec(ds.efficiency?.claimed_mileage)],
        ['Real-World Mileage', formatSpec(ds.efficiency?.real_world_mileage)],
        ['EV Claimed Range', formatSpec(ds.efficiency?.ev_range_claimed_km, 'km')],
        ['EV Real-World Range', formatSpec(ds.efficiency?.ev_range_real_world_km, 'km')],
        ['AC / DC Charging', ds.efficiency?.charging_time_ac || ds.efficiency?.charging_time_dc ? `${formatSpec(ds.efficiency?.charging_time_ac)} / ${formatSpec(ds.efficiency?.charging_time_dc)}` : 'N/A'],
      ],
    },
    {
      title: 'Comfort, Audio & Safety',
      items: [
        ['Ventilated / Heated Seats', `${formatSpec(ds.comfort?.ventilated_seats)} / ${formatSpec(ds.comfort?.heated_seats)}`],
        ['Sunroof & Climate', `${formatSpec(ds.comfort?.sunroof_type)} • ${formatSpec(ds.comfort?.climate_control_zones)}`],
        ['Screen & CarPlay', `${formatSpec(ds.infotainment?.screen_size)} (${formatSpec(ds.infotainment?.android_auto_apple_carplay)})`],
        ['Audio System', ds.infotainment?.speaker_count ? `${ds.infotainment.speaker_count} Speakers (${formatSpec(ds.infotainment.audio_brand)})` : 'N/A'],
        ['Tyre & Wheels', `${formatSpec(ds.wheels?.tyre_size)} (${formatSpec(ds.wheels?.wheel_type)})`],
        ['NCAP Safety & ADAS', `${car.specs.ncap_rating > 0 ? `${car.specs.ncap_rating}★ (${car.specs.ncap_body})` : 'N/A'} • ADAS: ${formatSpec(ds.safety?.adas_features)}`],
        ['Warranty & Service', `${formatSpec(ds.warranty?.warranty)} • ${formatSpec(ds.warranty?.service_interval)}`],
      ],
    },
  ];

  return (
    <section className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-600 hover:text-red-500 dark:text-zinc-400"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </Link>

      <div className="grid gap-6 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:grid-cols-2 lg:p-8">
        <div>
          <CarGalleryCarousel
            car={car}
            variant="detail"
            heightClass="h-64 sm:h-80"
          />
        </div>

        <div className="flex flex-col justify-between space-y-5">
          <div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-red-600/15 px-3 py-1 text-xs font-bold uppercase text-red-600 dark:text-red-400">
                {car.body_type} • {car.fuel_type} • {car.seating > 0 ? `${car.seating} Seater` : 'Seating TBA'}
              </span>
              {car.model_year && (
                <span className="rounded-full bg-zinc-900 px-3 py-1 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                  MY {car.model_year}
                </span>
              )}
              {car.availability_status && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    car.availability_status === 'Upcoming'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {car.availability_status}{car.launch_date ? ` • ${car.launch_date}` : ''}
                </span>
              )}
              {!car.sold_in_india && (
                <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                  Not sold in India – converted price
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white sm:text-3xl">
              {car.brand} {car.model}
            </h1>
            {modelVariants.length > 1 ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Variant:
                </label>
                <select
                  value={car.id}
                  onChange={(e) => navigate(`/cars/${e.target.value}`)}
                  className="max-w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm font-semibold text-zinc-900 focus:border-red-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                >
                  {modelVariants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.variant} ({v.fuel_type} • {v.specs?.transmission}) — {formatLakhs(v.ex_showroom_inr)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                Variant: {car.variant}
              </p>
            )}
            <p className="mt-3 text-sm text-zinc-700 dark:text-zinc-300">{car.summary}</p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {priceUpdatedText && (
                  <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    Price updated on {priceUpdatedText}
                  </span>
                )}
                {typeof recentDelta === 'number' && recentDelta !== 0 && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      recentDelta < 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {recentDelta < 0 ? (
                      <>
                        <TrendingDown className="h-3 w-3" />
                        Price dropped {formatINR(Math.abs(recentDelta))}
                      </>
                    ) : (
                      <>
                        <TrendingUp className="h-3 w-3" />
                        Price increased {formatINR(recentDelta)}
                      </>
                    )}
                  </span>
                )}
              </div>

              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Pick city for estimated on-road price"
                className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                {cities.map((c) => (
                  <option key={c.city} value={c.city}>
                    City: {c.city}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{car.price_label || 'Ex-Showroom Price'}</span>
              <span className="text-xl font-extrabold text-zinc-900 dark:text-white">
                {hasPrice ? `${formatINR(car.ex_showroom_inr)} (${formatLakhs(car.ex_showroom_inr)})` : 'Price TBA'}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Est. {city} RTO + Insurance + Charges</span>
              <span>{hasPrice ? `+ ${formatINR(onRoadChargesEstimate)}` : 'TBA'}</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between border-t border-zinc-200 pt-2 dark:border-zinc-800">
              <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                Estimated On-Road Price ({city})
              </span>
              <span className="text-lg font-extrabold text-red-600 dark:text-red-400">
                {hasPrice ? `${formatINR(cityOnRoadEstimate)} (${formatLakhs(cityOnRoadEstimate)})` : 'Price TBA'}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              Prices are ex-showroom and may change. Please confirm with your dealer. On-road prices are estimates.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to={`/tco?carId=${car.id}`}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 px-4 py-2.5 text-sm font-bold text-white transition hover:from-red-500 hover:to-orange-400"
            >
              <Calculator className="h-4 w-4" />
              EMI &amp; 5/10-Year TCO
            </Link>
            <button
              type="button"
              onClick={() => toggleCompare(car.id)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${isCompared
                ? 'border-red-600 bg-red-600/10 text-red-600 dark:text-red-400'
                : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200'
                }`}
            >
              <Scale className="h-4 w-4" />
              {isCompared ? 'Added to Compare' : 'Add to Compare'}
            </button>
          </div>
        </div>
      </div>

      {/* Complete Car Flowchart Architecture View */}
      <CarFlowchartView flowchart={flowchart} car={car} />

      {/* Ex-Showroom Price History Chart & 30-Day Tracker */}
      <PriceHistoryChart car={car} />

      {/* Reliability Scorecard */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-500" />
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Reliability &amp; Ownership Ratings
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {scoreBars.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-zinc-100 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">{item.label}</span>
                <span className="font-bold text-red-600 dark:text-red-400">{item.value}/10</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-red-600 to-orange-500"
                  style={{ width: `${item.value * 10}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Grouped Detailed Specifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        {groupedSpecs.map((group) => (
          <div
            key={group.title}
            className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
          >
            <h2 className="mb-3 text-base font-extrabold uppercase tracking-wide text-red-600 dark:text-red-400">
              {group.title}
            </h2>
            <dl className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
              {group.items.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
                  <dd className="text-right font-semibold text-zinc-900 dark:text-white">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>

      {/* Features & Pros / Cons */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <h2 className="mb-4 text-lg font-bold text-zinc-900 dark:text-white">Key Features</h2>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {car.features_list.map((feat) => (
            <li
              key={feat}
              className="flex items-center gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-sm text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              {feat}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-5 sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-emerald-800 dark:text-emerald-300">
            <ThumbsUp className="h-5 w-5" />
            Pros
          </h2>
          <ul className="space-y-2 text-sm text-emerald-950 dark:text-emerald-100">
            {car.pros.map((pro) => (
              <li key={pro} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                {pro}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-rose-500/30 bg-rose-500/10 p-5 sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-rose-800 dark:text-rose-300">
            <ThumbsDown className="h-5 w-5" />
            Cons
          </h2>
          <ul className="space-y-2 text-sm text-rose-950 dark:text-rose-100">
            {car.cons.map((con) => (
              <li key={con} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                {con}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Available Exterior Colours (photo stays unchanged; updates with selected variant) */}
      <AvailableColoursSection
        colours={car.available_colours || car.colours || []}
        variantName={`${car.brand} ${car.model} — ${car.variant}`}
      />
    </section>
  );
}
