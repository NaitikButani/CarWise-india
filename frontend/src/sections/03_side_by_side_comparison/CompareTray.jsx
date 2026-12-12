/**
 * SECTION 3 SUB-COMPONENT: STICKY COMPARE TRAY (SPORTY DARK & WHITE THEME)
 * Floats at the bottom whenever the user shortlists 1-4 cars.
 */

import { Link } from 'react-router-dom';
import { Scale, X } from 'lucide-react';
import { useCompare } from '../../shared/CompareContext';

export default function CompareTray() {
  const { selectedIds, clearCompare } = useCompare();

  if (selectedIds.length === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-white shadow-2xl dark:border-red-500/40">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Scale className="h-4 w-4 text-red-500" />
          <span>
            <strong>{selectedIds.length}</strong> / 4 cars selected for comparison
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearCompare}
            className="rounded-lg p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
            aria-label="Clear selected cars"
          >
            <X className="h-4 w-4" />
          </button>

          {selectedIds.length >= 2 ? (
            <Link
              to="/compare"
              className="rounded-xl bg-red-600 px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-white transition hover:bg-red-500"
            >
              Compare Now
            </Link>
          ) : (
            <span className="text-xs text-zinc-400">Pick 1 more</span>
          )}
        </div>
      </div>
    </div>
  );
}
