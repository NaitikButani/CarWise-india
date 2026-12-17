/**
 * SECTION 5: LOAN EMI + 5-YEAR & 10-YEAR TCO CALCULATOR
 * Summarizes:
 * 1. Loan EMI Calculator: auto-fills selected car's on-road price (or allows
 *    custom override), down payment %, interest rate %, tenure (default 5 yrs).
 * 2. Outputs Monthly EMI, Total Interest Paid, Total Loan Amount Paid.
 * 3. Separates Capital Cost (On-Road + Interest) from Running Cost (5-Yr & 10-Yr),
 *    supporting annual km (default 12,000), fuel prices, and Home vs Public EV charging split.
 * 4. Displays Combined 5-Yr & 10-Yr Net Ownership Cost + explicit assumptions.
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calculator } from 'lucide-react';
import { api } from '../../shared/api';
import { useCity } from '../../shared/CityContext';
import { formatShortDate } from '../../shared/DisclaimerFooter';
import { formatINR, formatLakhs } from '../../shared/format';

export default function TCOCalculatorSection() {
  const [searchParams] = useSearchParams();
  const initialCarId = searchParams.get('carId') || '';
  const { city, cityInfo, estimateOnRoad } = useCity();

  const [cars, setCars] = useState([]);
  const [form, setForm] = useState({
    car_id: initialCarId,
    on_road_price_inr: '',
    down_payment_percent: 20,
    loan_interest_rate: 9.0,
    loan_tenure_years: 5,
    annual_km: 12000,
    petrol_price_inr: cityInfo?.petrol_inr || 105,
    diesel_price_inr: cityInfo?.diesel_inr || 92,
    cng_price_inr: cityInfo?.cng_inr || 80,
    electricity_rate_inr: cityInfo?.electricity_inr || 8,
    ev_home_charge_percent: 80,
    ev_public_tariff_inr: 18,
  });
  const [tco, setTco] = useState(null);
  const [error, setError] = useState('');

  // Auto-fill live city fuel prices & city on-road estimate whenever selected city changes
  useEffect(() => {
    if (!cityInfo) return;
    setForm((prev) => {
      const chosen = cars.find((c) => c.id === prev.car_id);
      return {
        ...prev,
        petrol_price_inr: cityInfo.petrol_inr,
        diesel_price_inr: cityInfo.diesel_inr,
        cng_price_inr: cityInfo.cng_inr,
        electricity_rate_inr: cityInfo.electricity_inr,
        on_road_price_inr:
          chosen && chosen.ex_showroom_inr > 0
            ? estimateOnRoad(chosen.ex_showroom_inr) || chosen.on_road_estimate_inr
            : prev.on_road_price_inr,
      };
    });
  }, [cityInfo, cars.length]);

  useEffect(() => {
    api
      .listCars()
      .then((list) => {
        setCars(list);
        const chosen =
          list.find((c) => c.id === initialCarId) ||
          list.find((c) => c.ex_showroom_inr > 0) ||
          list[0];
        if (chosen) {
          setForm((prev) => ({
            ...prev,
            car_id: chosen.id,
            on_road_price_inr:
              chosen.ex_showroom_inr > 0
                ? estimateOnRoad(chosen.ex_showroom_inr) || chosen.on_road_estimate_inr
                : 1000000,
          }));
        }
      })
      .catch((err) => setError(err.message));
  }, [initialCarId]);

  useEffect(() => {
    if (!form.car_id) return;
    setError('');
    const payload = {
      ...form,
      on_road_price_inr: form.on_road_price_inr ? Number(form.on_road_price_inr) : null,
    };
    api
      .calculateTCO(payload)
      .then((res) => setTco(res))
      .catch((err) => setError(err.message));
  }, [form]);

  const handleCarSelect = (carId) => {
    const chosen = cars.find((c) => c.id === carId);
    setForm((prev) => ({
      ...prev,
      car_id: carId,
      on_road_price_inr:
        chosen && chosen.ex_showroom_inr > 0
          ? estimateOnRoad(chosen.ex_showroom_inr) || chosen.on_road_estimate_inr
          : prev.on_road_price_inr || 1000000,
    }));
  };

  return (
    <section className="space-y-6">
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex items-center gap-2">
          <Calculator className="h-6 w-6 text-red-500" />
          <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white">
            Loan EMI &amp; 5-Year / 10-Year Ownership Calculator
          </h1>
        </div>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Separates Capital Cost (On-Road + Loan Interest) from Running Cost (Fuel/EV + Insurance +
          Maintenance) across 5-year and 10-year horizons.
          {formatShortDate(cityInfo?.updated_at) && (
            <span className="ml-2 inline-block rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {city} fuel prices updated on {formatShortDate(cityInfo.updated_at)}
            </span>
          )}
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <span className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Select Car
            </span>
            <select
              value={form.car_id}
              onChange={(e) => handleCarSelect(e.target.value)}
              className="mt-2 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            >
              {cars.map((car) => (
                <option key={car.id} value={car.id}>
                  {car.brand} {car.model} ({car.fuel_type} • {formatLakhs(car.on_road_estimate_inr)})
                </option>
              ))}
            </select>
          </label>

          <label className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <span className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Car On-Road Price (INR)
            </span>
            <input
              type="number"
              step="10000"
              value={form.on_road_price_inr}
              onChange={(e) => setForm((p) => ({ ...p, on_road_price_inr: e.target.value }))}
              className="mt-2 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>

          <label className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex justify-between text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              <span>Down Payment</span>
              <span className="text-red-600 dark:text-red-400">{form.down_payment_percent}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={form.down_payment_percent}
              onChange={(e) => setForm((p) => ({ ...p, down_payment_percent: Number(e.target.value) }))}
              className="mt-4 w-full accent-red-600"
            />
          </label>

          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <label className="text-xs text-zinc-600 dark:text-zinc-400">
              Interest (%)
              <input
                type="number"
                step="0.25"
                value={form.loan_interest_rate}
                onChange={(e) => setForm((p) => ({ ...p, loan_interest_rate: Number(e.target.value) || 0 }))}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-sm font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
            <label className="text-xs text-zinc-600 dark:text-zinc-400">
              Tenure (Yrs)
              <input
                type="number"
                min="1"
                max="8"
                value={form.loan_tenure_years}
                onChange={(e) => setForm((p) => ({ ...p, loan_tenure_years: Number(e.target.value) || 5 }))}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-sm font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
          </div>

          <label className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <span className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Km Driven / Year
            </span>
            <input
              type="number"
              step="1000"
              value={form.annual_km}
              onChange={(e) => setForm((p) => ({ ...p, annual_km: Number(e.target.value) || 12000 }))}
              className="mt-2 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </label>

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <label className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Petrol ₹
              <input
                type="number"
                value={form.petrol_price_inr}
                onChange={(e) => setForm((p) => ({ ...p, petrol_price_inr: Number(e.target.value) || 105 }))}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
            <label className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Diesel ₹
              <input
                type="number"
                value={form.diesel_price_inr}
                onChange={(e) => setForm((p) => ({ ...p, diesel_price_inr: Number(e.target.value) || 92 }))}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
            <label className="text-[11px] text-zinc-600 dark:text-zinc-400">
              CNG ₹
              <input
                type="number"
                value={form.cng_price_inr}
                onChange={(e) => setForm((p) => ({ ...p, cng_price_inr: Number(e.target.value) || 80 }))}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <label className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Home EV (₹/kWh)
              <input
                type="number"
                value={form.electricity_rate_inr}
                onChange={(e) => setForm((p) => ({ ...p, electricity_rate_inr: Number(e.target.value) || 8 }))}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
            <label className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Public EV (₹/kWh)
              <input
                type="number"
                value={form.ev_public_tariff_inr}
                onChange={(e) => setForm((p) => ({ ...p, ev_public_tariff_inr: Number(e.target.value) || 18 }))}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              />
            </label>
          </div>

          <label className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex justify-between text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              <span>Home vs Public EV</span>
              <span className="text-emerald-500">
                {form.ev_home_charge_percent}% / {100 - form.ev_home_charge_percent}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="10"
              value={form.ev_home_charge_percent}
              onChange={(e) => setForm((p) => ({ ...p, ev_home_charge_percent: Number(e.target.value) }))}
              className="mt-4 w-full accent-emerald-500"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {tco && (
        <>
          {/* Capital Cost + EMI vs 5-Yr & 10-Yr Running Cost */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Capital Cost / Loan EMI Card */}
            <div className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-red-950 p-6 text-white shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-red-400">
                1. Capital Cost &amp; Loan EMI
              </p>
              <h2 className="mt-1 text-lg font-bold">{tco.car_name}</h2>
              <p className="mt-4 text-3xl font-extrabold">{formatINR(tco.monthly_emi_inr)}/mo</p>
              <p className="text-xs text-zinc-300">
                Monthly EMI for {form.loan_tenure_years} yrs @ {form.loan_interest_rate}%
              </p>

              <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-300">On-Road Price</dt>
                  <dd className="font-semibold">{formatINR(tco.on_road_price_inr)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-300">Down Payment ({form.down_payment_percent}%)</dt>
                  <dd className="font-semibold">{formatINR(tco.down_payment_inr)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-300">Total Interest Paid</dt>
                  <dd className="font-semibold text-amber-400">{formatINR(tco.total_loan_interest_inr)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-300">Total Amount Paid</dt>
                  <dd className="font-semibold">{formatINR(tco.total_loan_amount_paid_inr)}</dd>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-2">
                  <dt className="font-bold text-white">Total Capital Cost</dt>
                  <dd className="font-extrabold text-red-300">{formatINR(tco.capital_cost_inr)}</dd>
                </div>
              </dl>
            </div>

            {/* 5-Year & 10-Year Running vs Combined TCO */}
            <div className="grid gap-6 md:grid-cols-2 lg:col-span-2">
              <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  2. 5-Year Ownership Summary
                </p>
                <p className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white">
                  {formatINR(tco.final_net_cost_5yr_inr)}
                </p>
                <p className="text-xs text-zinc-500">
                  Combined Net 5-Year TCO ({formatLakhs(tco.final_net_cost_5yr_inr)})
                </p>

                <dl className="mt-4 space-y-2 border-t border-zinc-100 pt-3 text-sm dark:border-zinc-800">
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Capital Cost</dt>
                    <dd className="font-semibold">{formatINR(tco.capital_cost_inr)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">5-Yr Fuel / Electricity</dt>
                    <dd className="font-semibold">{formatINR(tco.five_year_energy_cost_inr)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">5-Yr Insurance + Service</dt>
                    <dd className="font-semibold">
                      {formatINR(tco.five_year_insurance_inr + tco.five_year_maintenance_inr)}
                    </dd>
                  </div>
                  <div className="flex justify-between font-bold">
                    <dt className="text-zinc-700 dark:text-zinc-300">5-Yr Running Cost</dt>
                    <dd className="text-red-600 dark:text-red-400">
                      {formatINR(tco.five_year_running_cost_inr)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <dt>Less: Est. 5-Yr Resale</dt>
                    <dd className="font-bold">− {formatINR(tco.five_year_resale_value_inr)}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  3. 10-Year Ownership Summary
                </p>
                <p className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white">
                  {formatINR(tco.final_net_cost_10yr_inr)}
                </p>
                <p className="text-xs text-zinc-500">
                  Combined Net 10-Year TCO • ₹{tco.cost_per_km_inr}/km net
                </p>

                <dl className="mt-4 space-y-2 border-t border-zinc-100 pt-3 text-sm dark:border-zinc-800">
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Capital Cost</dt>
                    <dd className="font-semibold">{formatINR(tco.capital_cost_inr)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">10-Yr Fuel / Electricity</dt>
                    <dd className="font-semibold">{formatINR(tco.ten_year_energy_cost_inr)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">10-Yr Insurance + Service</dt>
                    <dd className="font-semibold">
                      {formatINR(tco.ten_year_insurance_inr + tco.ten_year_maintenance_inr)}
                    </dd>
                  </div>
                  <div className="flex justify-between font-bold">
                    <dt className="text-zinc-700 dark:text-zinc-300">10-Yr Running Cost</dt>
                    <dd className="text-red-600 dark:text-red-400">
                      {formatINR(tco.ten_year_running_cost_inr)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <dt>Less: Est. 10-Yr Resale</dt>
                    <dd className="font-bold">− {formatINR(tco.estimated_resale_value_inr)}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <strong>Assumptions &amp; Estimates:</strong> {tco.assumptions_note}
          </div>
        </>
      )}
    </section>
  );
}
