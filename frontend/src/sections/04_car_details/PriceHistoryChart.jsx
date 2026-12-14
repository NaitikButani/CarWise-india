/**
 * SECTION 4 COMPONENT: VARIANT PRICE HISTORY CHART & 30-DAY CHANGE BADGE
 * =======================================================================
 * Summary of what this component does:
 * 1. Concept: Never overwrites old prices — visualizes historical ex-showroom prices
 *    alongside the date of the latest update and 30-day drop/increase badge.
 * 2. Algorithm:
 *    - Fetches `GET /api/price-updates/history/{variant_id}`.
 *    - Builds chronological `(label, price)` coordinates starting from the earliest
 *      `old_price` through every applied `new_price` entry.
 *    - Renders a responsive SVG line chart + change table.
 */

import { useEffect, useMemo, useState } from 'react';
import { Calendar, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '../../shared/api';
import { formatINR, formatLakhs } from '../../shared/format';
import { formatShortDate } from '../../shared/DisclaimerFooter';

export default function PriceHistoryChart({ car }) {
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!car?.id) return;
    setLoading(true);
    api
      .getVariantPriceHistory(car.id)
      .then((res) => setPayload(res))
      .catch(() => setPayload(null))
      .finally(() => setLoading(false));
  }, [car?.id]);

  // Build chronological points from price_history entries
  const points = useMemo(() => {
    const hist = payload?.history || [];
    if (hist.length === 0) {
      return [
        {
          label: formatShortDate(car?.price_updated_at) || 'Current',
          price: car?.ex_showroom_inr || 0,
          source: car?.price_source || 'Catalog',
        },
      ];
    }
    const list = [
      {
        label: 'Initial',
        price: hist[0].old_price,
        source: 'Previous',
      },
    ];
    hist.forEach((h) => {
      list.push({
        label: formatShortDate(h.changed_at) || h.changed_at.slice(0, 10),
        price: h.new_price,
        source: h.source,
      });
    });
    return list;
  }, [payload, car]);

  const width = 560;
  const height = 160;
  const padX = 36;
  const padY = 22;
  const prices = points.map((p) => p.price);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = Math.max(maxP - minP, Math.round(minP * 0.05), 10000);
  const lowBound = Math.max(0, minP - span * 0.25);
  const highBound = maxP + span * 0.25;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const ratio = (p.price - lowBound) / Math.max(highBound - lowBound, 1);
    const y = height - padY - ratio * (height - padY * 2);
    return { ...p, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const updatedLabel = formatShortDate(payload?.price_updated_at || car?.price_updated_at);
  const recentDelta = payload?.recent_price_change_inr ?? car?.recent_price_change_inr;

  return (
    <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Ex-Showroom Price History
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <Calendar className="h-3.5 w-3.5" />
            {updatedLabel ? `Price updated on ${updatedLabel}` : 'Catalog baseline price (no automated changes yet)'}
          </p>
        </div>

        {typeof recentDelta === 'number' && recentDelta !== 0 && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              recentDelta < 0
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {recentDelta < 0 ? (
              <>
                <TrendingDown className="h-3.5 w-3.5" />
                Price dropped {formatINR(Math.abs(recentDelta))} (30d)
              </>
            ) : (
              <>
                <TrendingUp className="h-3.5 w-3.5" />
                Price increased {formatINR(recentDelta)} (30d)
              </>
            )}
          </span>
        )}
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-zinc-500">Loading price history...</p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="overflow-x-auto rounded-2xl border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
            <svg viewBox={`0 0 ${width} ${height}`} className="h-40 w-full min-w-[360px]">
              {[0.25, 0.5, 0.75].map((r) => (
                <line
                  key={r}
                  x1={padX}
                  x2={width - padX}
                  y1={padY + r * (height - padY * 2)}
                  y2={padY + r * (height - padY * 2)}
                  stroke="currentColor"
                  className="text-zinc-200 dark:text-zinc-800"
                  strokeDasharray="4 4"
                />
              ))}

              {coords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylinePoints}
                />
              )}

              {coords.map((pt, idx) => (
                <g key={idx}>
                  <circle cx={pt.x} cy={pt.y} r="5" fill="#dc2626" stroke="#fff" strokeWidth="2" />
                  <text
                    x={pt.x}
                    y={Math.max(13, pt.y - 10)}
                    textAnchor="middle"
                    className="fill-zinc-800 text-[10px] font-bold dark:fill-zinc-200"
                  >
                    {formatLakhs(pt.price)}
                  </text>
                  <text
                    x={pt.x}
                    y={height - 4}
                    textAnchor="middle"
                    className="fill-zinc-500 text-[9px]"
                  >
                    {pt.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          {(payload?.history || []).length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                    <th className="py-1.5 pr-3">Date</th>
                    <th className="py-1.5 pr-3">Old Price</th>
                    <th className="py-1.5 pr-3">New Price</th>
                    <th className="py-1.5 pr-3">Change</th>
                    <th className="py-1.5">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {payload.history.map((h) => (
                    <tr key={h.history_id}>
                      <td className="py-1.5 pr-3">{formatShortDate(h.changed_at) || h.changed_at}</td>
                      <td className="py-1.5 pr-3">{formatINR(h.old_price)}</td>
                      <td className="py-1.5 pr-3 font-bold">{formatINR(h.new_price)}</td>
                      <td
                        className={`py-1.5 pr-3 font-bold ${
                          h.change_amount < 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {h.change_amount >= 0 ? '+' : ''}
                        {formatINR(h.change_amount)} ({h.change_percent >= 0 ? '+' : ''}
                        {h.change_percent}%)
                      </td>
                      <td className="py-1.5 text-zinc-500">{h.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

