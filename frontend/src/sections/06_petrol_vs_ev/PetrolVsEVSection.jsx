/**
 * SECTION 6: PETROL VS EV RUNNING COST COMPARISON (SPORTY DARK & WHITE THEME)
 * Compares Monthly, Yearly, and 10-Year EV savings based on user's daily running (km/day).
 */

import { useEffect, useState } from 'react';
import { BatteryCharging, Fuel, Zap } from 'lucide-react';
import { api } from '../../shared/api';
import { useCity } from '../../shared/CityContext';
import { formatShortDate } from '../../shared/DisclaimerFooter';
import { formatINR, formatLakhs } from '../../shared/format';

export default function PetrolVsEVSection() {
  const { city, cityInfo } = useCity();
  const [petrolCars, setPetrolCars] = useState([]);
  const [evCars, setEvCars] = useState([]);
  const [form, setForm] = useState({
    daily_running_km: 40,
    petrol_car_id: '',
    ev_car_id: '',
    petrol_price_inr: cityInfo?.petrol_inr || 105,
    electricity_rate_inr: cityInfo?.electricity_inr || 8,
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!cityInfo) return;
    setForm((prev) => ({
      ...prev,
      petrol_price_inr: cityInfo.petrol_inr,
      electricity_rate_inr: cityInfo.electricity_inr,
    }));
  }, [cityInfo]);

  useEffect(() => {
    api
      .listCars()
      .then((cars) => {
        const petrol = cars.filter((c) => c.fuel_type === 'Petrol');
        const ev = cars.filter((c) => c.fuel_type === 'EV');
        setPetrolCars(petrol);
        setEvCars(ev);
        setForm((prev) => ({
          ...prev,
          petrol_car_id: petrol[0]?.id || '',
          ev_car_id: ev[0]?.id || '',
        }));
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    setError('');
    const payload = {
      daily_running_km: form.daily_running_km,
      petrol_car_id: form.petrol_car_id || null,
      ev_car_id: form.ev_car_id || null,
      petrol_price_inr: form.petrol_price_inr,
      electricity_rate_inr: form.electricity_rate_inr,
    };
    api
      .comparePetrolVsEV(payload)
      .then((data) => setResult(data))
      .catch((err) => setError(err.message));
  }, [form]);

  return (
    <section className="space-y-6">
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex items-center gap-2">
          <Zap className="h-6 w-6 text-red-500" />
          <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white">
            Petrol vs EV Running Cost Comparison
          </h1>
        </div>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          See how much you save monthly, yearly, and over 10 years with an EV based on your daily
          commute.
          {formatShortDate(cityInfo?.updated_at) && (
            <span className="ml-2 inline-block rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {city} fuel prices updated on {formatShortDate(cityInfo.updated_at)}
            </span>
          )}
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex justify-between text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              <span>Daily Running</span>
              <span className="text-red-600 dark:text-red-400">{form.daily_running_km} km/day</span>
            </div>
            <input
              type="range"
              min="10"
              max="150"
              step="5"
              value={form.daily_running_km}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, daily_running_km: Number(e.target.value) }))
              }
              className="mt-3 w-full accent-red-600"
            />
            <div className="mt-2 flex gap-1">
              {[20, 40, 60, 80].map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, daily_running_km: km }))}
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${form.daily_running_km === km
                    ? 'bg-red-600 text-white'
                    : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>

          <label className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <span className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Petrol Car
            </span>
            <select
              value={form.petrol_car_id}
              onChange={(e) => setForm((prev) => ({ ...prev, petrol_car_id: e.target.value }))}
              className="mt-2 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            >
              {petrolCars.map((car) => (
                <option key={car.id} value={car.id}>
                  {car.brand} {car.model} ({car.specs.mileage_display})
                </option>
              ))}
            </select>
          </label>

          <label className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <span className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Electric Car (EV)
            </span>
            <select
              value={form.ev_car_id}
              onChange={(e) => setForm((prev) => ({ ...prev, ev_car_id: e.target.value }))}
              className="mt-2 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            >
              {evCars.map((car) => (
                <option key={car.id} value={car.id}>
                  {car.brand} {car.model} ({formatLakhs(car.on_road_estimate_inr)})
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <label className="text-xs text-zinc-600 dark:text-zinc-400">
              Petrol (₹/L)
              <input
                type="number"
                value={form.petrol_price_inr}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, petrol_price_inr: Number(e.target.value) || 105 }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-sm font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
            <label className="text-xs text-zinc-600 dark:text-zinc-400">
              Home EV (₹/kWh)
              <input
                type="number"
                value={form.electricity_rate_inr}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    electricity_rate_inr: Number(e.target.value) || 8,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-sm font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {result && (
        <>
          <div className="grid gap-4 rounded-3xl border border-zinc-800 bg-gradient-to-r from-zinc-900 via-zinc-900 to-emerald-950 p-6 text-white shadow-sm md:grid-cols-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                10-Year Fuel Savings with EV
              </p>
              <p className="mt-1 text-3xl font-extrabold">
                {formatINR(result.ten_year_running_savings_inr)}
              </p>
              <p className="mt-1 text-xs text-zinc-300">
                Based on {result.annual_km.toLocaleString('en-IN')} km/year
              </p>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Net 10-Yr Gain (After Price Diff)
              </p>
              <p className="mt-1 text-3xl font-extrabold">
                {formatINR(result.net_10yr_savings_after_price_diff_inr)}
              </p>
              <p className="mt-1 text-xs text-zinc-300">
                EV upfront difference: {formatINR(result.upfront_price_diff_inr)}
              </p>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                EV Breakeven Time
              </p>
              <p className="mt-1 text-3xl font-extrabold">
                {result.breakeven_years !== null ? `${result.breakeven_years} Years` : 'N/A'}
              </p>
              <p className="mt-1 text-xs text-zinc-300">
                Time for EV fuel savings to recover higher purchase price
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-rose-500/30 bg-white p-6 shadow-sm dark:bg-zinc-900">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <Fuel className="h-5 w-5" />
                <h2 className="text-lg font-bold">Petrol Running Cost</h2>
              </div>
              <dl className="mt-4 divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">Cost per km</dt>
                  <dd className="font-bold text-zinc-900 dark:text-white">
                    ₹{result.petrol_cost_per_km_inr}/km
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">Monthly Fuel Cost</dt>
                  <dd className="font-bold text-zinc-900 dark:text-white">
                    {formatINR(result.petrol_monthly_cost_inr)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">Yearly Fuel Cost</dt>
                  <dd className="font-bold text-zinc-900 dark:text-white">
                    {formatINR(result.petrol_yearly_cost_inr)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">10-Year Fuel Cost</dt>
                  <dd className="text-base font-extrabold text-rose-600 dark:text-rose-400">
                    {formatINR(result.petrol_10yr_fuel_cost_inr)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-3xl border border-emerald-500/30 bg-white p-6 shadow-sm dark:bg-zinc-900">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <BatteryCharging className="h-5 w-5" />
                <h2 className="text-lg font-bold">EV Running Cost</h2>
              </div>
              <dl className="mt-4 divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">Cost per km</dt>
                  <dd className="font-bold text-zinc-900 dark:text-white">
                    ₹{result.ev_cost_per_km_inr}/km
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">Monthly Electricity Cost</dt>
                  <dd className="font-bold text-zinc-900 dark:text-white">
                    {formatINR(result.ev_monthly_cost_inr)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">Yearly Electricity Cost</dt>
                  <dd className="font-bold text-zinc-900 dark:text-white">
                    {formatINR(result.ev_yearly_cost_inr)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-zinc-600 dark:text-zinc-400">10-Year Electricity Cost</dt>
                  <dd className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatINR(result.ev_10yr_electricity_cost_inr)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
