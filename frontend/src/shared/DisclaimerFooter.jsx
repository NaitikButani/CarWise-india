/**
 * GLOBAL PRICING DISCLAIMER & FUEL UPDATE TIMESTAMP FOOTER
 * =======================================================
 * Summary of what this component does:
 * Displays required ex-showroom & dealer confirmation disclaimers across every page,
 * clearly marks on-road prices as city estimates, and shows "Fuel prices updated on [date]".
 */

import { Info } from 'lucide-react';
import { useCity } from './CityContext';

export function formatShortDate(isoString) {
  if (!isoString) return null;
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function DisclaimerFooter() {
  const { city, cityInfo } = useCity();
  const fuelDate = formatShortDate(cityInfo?.updated_at);

  return (
    <footer className="mt-12 border-t border-zinc-200 bg-white/80 py-5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/80 dark:text-zinc-400">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
          <span>
            <strong>Disclaimer:</strong> Prices are ex-showroom and may change. Please confirm with
            your dealer. All on-road prices shown for <strong>{city}</strong> are estimates based on
            approximate state RTO &amp; insurance rates. Only licensed feeds or verified catalog data are displayed.
          </span>
        </p>
        {fuelDate && (
          <span className="shrink-0 rounded-full bg-zinc-100 px-3 py-1 font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            Fuel prices updated on {fuelDate} ({city})
          </span>
        )}
      </div>
    </footer>
  );
}
