/**
 * AVAILABLE COLOURS SECTION (Requirement 3 — No Photo Change)
 * Displays factory exterior paint swatches grouped by finish in strict order:
 * Solid, Metallic, Pearl, Matte, Satin, Special.
 * Filtered dynamically by the currently selected variant (`available_in_variants`).
 */

import { Palette } from 'lucide-react';
import { formatINR } from './format';
import { FINISH_LABELS, FINISH_ORDER, formatColourLabel, getSwatchStyle } from './colourUtils';

export function ColourSwatchCircle({ colour, size = 'md' }) {
  const isFlat = colour?.finish === 'matte' || colour?.finish === 'satin';
  const isSpecial = colour?.finish === 'special';
  const sizeClass = size === 'sm' ? 'h-5 w-5' : 'h-8 w-8';

  return (
    <span
      className={`relative inline-block shrink-0 rounded-full border ${sizeClass} ${
        isFlat
          ? 'border-zinc-500/70 saturate-[0.9] shadow-inner'
          : isSpecial
          ? 'border-amber-400 ring-2 ring-amber-400/30 shadow-md'
          : 'border-zinc-300 shadow-sm dark:border-zinc-600'
      }`}
      style={getSwatchStyle(colour)}
      title={formatColourLabel(colour)}
    />
  );
}

export default function AvailableColoursSection({ colours = [], variantName = '', compact = false }) {
  const totalCount = colours.length;
  const matteCount = colours.filter((c) => c.finish === 'matte').length;

  const grouped = FINISH_ORDER.map((finish) => ({
    finish,
    label: FINISH_LABELS[finish],
    items: colours.filter((c) => (c.finish || 'metallic') === finish),
  })).filter((g) => g.items.length > 0);

  return (
    <div
      className={`rounded-3xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Palette className="h-5 w-5 text-red-500" />
          <h2 className={`${compact ? 'text-base' : 'text-lg'} font-bold text-zinc-900 dark:text-white`}>
            Available in these colours
          </h2>
        </div>
        {totalCount > 0 && (
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            Available in {totalCount} {totalCount === 1 ? 'colour' : 'colours'}
            {matteCount > 0 ? `, including ${matteCount} matte ${matteCount === 1 ? 'option' : 'options'}` : ''}
          </span>
        )}
      </div>

      {variantName && (
        <p className="mb-4 text-xs text-zinc-500 dark:text-zinc-400">
          Showing factory shades confirmed for variant: <strong className="text-zinc-800 dark:text-zinc-200">{variantName}</strong>
        </p>
      )}

      {totalCount === 0 ? (
        <p className="rounded-2xl border border-zinc-100 bg-zinc-50 p-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
          Factory colour data for this variant is N/A.
        </p>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <div key={group.finish} className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {group.label} ({group.items.length})
              </h3>
              <div className={`grid gap-2.5 ${compact ? 'sm:grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
                {group.items.map((colour) => (
                  <div
                    key={colour.colour_id}
                    className="flex items-center gap-3 rounded-2xl border border-zinc-100 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <ColourSwatchCircle colour={colour} size={compact ? 'sm' : 'md'} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                        {formatColourLabel(colour)}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {colour.finish === 'matte' && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white dark:bg-zinc-700">
                            Matte
                          </span>
                        )}
                        {colour.dual_tone && (
                          <span className="rounded bg-red-600/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-400">
                            Dual-tone
                          </span>
                        )}
                        {colour.extra_cost_inr > 0 && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            Extra cost: {formatINR(colour.extra_cost_inr)}
                          </span>
                        )}
                        {colour.special_program && (
                          <span className="rounded bg-purple-600/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                            {colour.special_program}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="mt-4 border-t border-zinc-100 pt-3 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        Colours shown are approximate. Check with the dealer for exact shades and availability.
      </p>
    </div>
  );
}
