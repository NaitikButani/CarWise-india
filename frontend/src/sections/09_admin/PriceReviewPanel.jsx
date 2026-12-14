/**
 * SECTION 9 SUB-COMPONENT: AUTOMATIC PRICE UPDATE REVIEW & FUEL SYNC CONSOLE
 * ===========================================================================
 * Summary of what this component does:
 * 1. Provider Switcher + "Run Update Now" button (Surepass Car Price Check API,
 *    Licensed JSON Feed, Auto.dev, or configured backend default).
 * 2. Manual CSV / JSON import fallback adapter form (runs matching + ±15% safety checks).
 * 3. Last Run Status banner (Checked, Updated, Flagged >15%, Unmatched, Skipped, Errors).
 * 4. Pending Review Queue with Approve / Reject buttons.
 * 5. Unmatched Cars Report & Immutable Price Change Log (`price_history`).
 * 6. City Fuel Prices Sync button.
 */

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  DollarSign,
  Fuel,
  Play,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../shared/api';
import { useCity } from '../../shared/CityContext';
import { formatINR } from '../../shared/format';
import { formatShortDate } from '../../shared/DisclaimerFooter';

const SAMPLE_CSV = `variant_id,brand,model,variant_name,ex_showroom_price_inr,city
maruti-suzuki-alto-k10-std-o-mt,Maruti Suzuki,Alto K10,Std (O) MT,385000,Delhi
hyundai-creta-e-petrol-mt,Hyundai,Creta,E Petrol MT,1125000,Mumbai`;

export default function PriceReviewPanel({ onDataChanged, onNotify, onError }) {
  const { refreshFuelPrices } = useCity();
  const [statusData, setStatusData] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [running, setRunning] = useState(false);
  const [syncingFuel, setSyncingFuel] = useState(false);
  const [rawImport, setRawImport] = useState('');
  const [importing, setImporting] = useState(false);
  const [activeTab, setActiveTab] = useState('review');

  const loadStatus = async () => {
    try {
      const res = await api.getPriceUpdatesStatus();
      setStatusData(res);
    } catch (err) {
      onError?.(err);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleRunUpdateNow = async () => {
    setRunning(true);
    try {
      const res = await api.runPriceUpdate(selectedProvider || null);
      const run = res.run;
      onNotify?.(
        `Price update run (${run.status}): ${run.checked_count} checked, ${run.updated_count} updated, ${run.flagged_count} flagged (>15%), ${run.unmatched_count} unmatched.`
      );
      await loadStatus();
      onDataChanged?.();
    } catch (err) {
      onError?.(err);
    } finally {
      setRunning(false);
    }
  };

  const handleSyncFuel = async () => {
    setSyncingFuel(true);
    try {
      const res = await api.syncFuelPrices();
      refreshFuelPrices();
      onNotify?.(
        res.error
          ? `Fuel prices fallback applied (${res.updated_cities} cities). Note: ${res.error}`
          : `Synced city fuel prices for ${res.updated_cities} Indian cities.`
      );
    } catch (err) {
      onError?.(err);
    } finally {
      setSyncingFuel(false);
    }
  };

  const handleManualImport = async () => {
    if (!rawImport.trim()) return;
    setImporting(true);
    try {
      const res = await api.importManualPrices(rawImport, 'auto');
      const run = res.run;
      onNotify?.(
        `Manual price import (${run.status}): ${run.updated_count} updated, ${run.flagged_count} sent to Review Queue, ${run.unmatched_count} unmatched.`
      );
      setRawImport('');
      await loadStatus();
      onDataChanged?.();
    } catch (err) {
      onError?.(err);
    } finally {
      setImporting(false);
    }
  };

  const handleApprove = async (reviewId) => {
    try {
      await api.approvePriceReview(reviewId);
      onNotify?.('Approved flagged price update and appended to Price History.');
      await loadStatus();
      onDataChanged?.();
    } catch (err) {
      onError?.(err);
    }
  };

  const handleReject = async (reviewId) => {
    try {
      await api.rejectPriceReview(reviewId);
      onNotify?.('Rejected flagged price update; existing price kept unchanged.');
      await loadStatus();
    } catch (err) {
      onError?.(err);
    }
  };

  const lastRun = statusData?.last_run;
  const pending = statusData?.pending_reviews || [];
  const unmatched = statusData?.unmatched || [];
  const history = statusData?.history || [];
  const runs = statusData?.runs || [];

  return (
    <div className="space-y-5 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <DollarSign className="h-5 w-5 text-red-500" />
          <div>
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
              Automatic Price Update &amp; Safety Review Console
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Active adapter: <strong>{statusData?.active_provider || 'surepass'}</strong> •
              Surepass API:{' '}
              <strong className={statusData?.surepass_configured ? 'text-emerald-600' : 'text-amber-600'}>
                {statusData?.surepass_configured ? 'Configured' : 'Add SUREPASS_API_TOKEN in .env'}
              </strong>{' '}
              • Guardrail: &gt; ±15% requires manual Admin approval.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value)}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            title="Choose swappable price provider"
          >
            <option value="">Default ({statusData?.active_provider || 'surepass'})</option>
            <option value="surepass">Surepass Car Price API</option>
            <option value="json_feed">Licensed JSON Feed</option>
            <option value="autodev">Auto.dev API (Global)</option>
          </select>

          <button
            type="button"
            disabled={syncingFuel}
            onClick={handleSyncFuel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-zinc-800 hover:border-red-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <Fuel className={`h-3.5 w-3.5 text-amber-500 ${syncingFuel ? 'animate-spin' : ''}`} />
            {syncingFuel ? 'Syncing Fuel...' : 'Sync City Fuel'}
          </button>

          <button
            type="button"
            disabled={running}
            onClick={handleRunUpdateNow}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-sm hover:bg-red-500 disabled:opacity-60"
          >
            <Play className={`h-3.5 w-3.5 ${running ? 'animate-pulse' : ''}`} />
            {running ? 'Running Update...' : 'Run Update Now'}
          </button>
        </div>
      </div>

      {lastRun ? (
        <div className="grid gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-950 sm:grid-cols-6">
          <div>
            <span className="block text-zinc-500">Last Run</span>
            <strong className="text-zinc-900 dark:text-white">
              {formatShortDate(lastRun.ran_at) || lastRun.ran_at}
            </strong>
            <span className="ml-1.5 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-bold uppercase dark:bg-zinc-800">
              {lastRun.status}
            </span>
          </div>
          <div>
            <span className="block text-zinc-500">Checked</span>
            <strong className="text-sm text-zinc-900 dark:text-white">{lastRun.checked_count}</strong>
          </div>
          <div>
            <span className="block text-zinc-500">Updated</span>
            <strong className="text-sm text-emerald-600">{lastRun.updated_count}</strong>
          </div>
          <div>
            <span className="block text-zinc-500">Flagged (&gt;15%)</span>
            <strong className="text-sm text-amber-600">{lastRun.flagged_count}</strong>
          </div>
          <div>
            <span className="block text-zinc-500">Unmatched</span>
            <strong className="text-sm text-rose-600">{lastRun.unmatched_count}</strong>
          </div>
          <div>
            <span className="block text-zinc-500">Skipped (Same)</span>
            <strong className="text-sm text-zinc-700 dark:text-zinc-300">{lastRun.skipped_count}</strong>
          </div>
          {lastRun.error_message && (
            <div className="sm:col-span-6 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
              {lastRun.error_message}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
          No automated or manual price runs recorded yet. Add <code>SUREPASS_API_TOKEN</code> in{' '}
          <code>backend/.env</code> (or Render Environment), or paste a CSV/JSON price batch below.
        </div>
      )}

      <div className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-zinc-700 dark:text-zinc-300">
            Manual CSV / JSON Price Import (Fallback Adapter)
          </h3>
          <button
            type="button"
            onClick={() => setRawImport(SAMPLE_CSV)}
            className="text-[11px] font-bold text-red-600 hover:underline dark:text-red-400"
          >
            Insert Sample CSV
          </button>
        </div>
        <textarea
          rows={3}
          value={rawImport}
          onChange={(e) => setRawImport(e.target.value)}
          placeholder='Paste CSV (variant_id,brand,model,variant_name,ex_showroom_price_inr) or JSON array...'
          className="w-full rounded-xl border border-zinc-200 bg-white p-2.5 font-mono text-xs text-zinc-900 focus:border-red-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="button"
          disabled={importing || !rawImport.trim()}
          onClick={handleManualImport}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-red-600 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
        >
          <Upload className="h-3.5 w-3.5" />
          {importing ? 'Processing...' : 'Import & Validate Prices'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-2 dark:border-zinc-800">
        {[
          { id: 'review', label: `Needs Review (${pending.length})` },
          { id: 'unmatched', label: `Unmatched (${unmatched.length})` },
          { id: 'history', label: `Price Change Log (${history.length})` },
          { id: 'runs', label: `Run Logs (${runs.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              activeTab === tab.id
                ? 'bg-red-600 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'review' && (
        <div className="space-y-2">
          {pending.length === 0 ? (
            <p className="text-xs text-zinc-500">No pending items exceeding ±15% safety threshold.</p>
          ) : (
            pending.map((item) => (
              <div
                key={item.review_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-zinc-900 dark:text-white">
                    {item.brand} {item.model} — {item.variant_name}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    Current: <strong>{formatINR(item.current_price)}</strong> → Proposed:{' '}
                    <strong className="text-red-600">
                      {item.proposed_price ? formatINR(item.proposed_price) : 'Invalid/Null'}
                    </strong>{' '}
                    • {item.reason}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleApprove(item.review_id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(item.review_id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 px-3 py-1.5 font-bold text-rose-600 hover:bg-rose-500/10"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'unmatched' && (
        <div className="overflow-x-auto">
          {unmatched.length === 0 ? (
            <p className="text-xs text-zinc-500">No unmatched incoming price rows.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                  <th className="py-2 pr-3">Incoming Variant ID</th>
                  <th className="py-2 pr-3">Brand / Model / Variant</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {unmatched.map((u) => (
                  <tr key={u.unmatched_id}>
                    <td className="py-2 pr-3 font-mono">{u.raw_variant_id || '—'}</td>
                    <td className="py-2 pr-3">
                      {u.raw_brand} {u.raw_model} {u.raw_variant}
                    </td>
                    <td className="py-2 pr-3 font-bold">
                      {u.incoming_price ? formatINR(u.incoming_price) : 'N/A'}
                    </td>
                    <td className="py-2 text-zinc-500">{u.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="overflow-x-auto">
          {history.length === 0 ? (
            <p className="text-xs text-zinc-500">No applied price changes logged yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Car &amp; Variant</th>
                  <th className="py-2 pr-3">Old → New</th>
                  <th className="py-2 pr-3">Diff</th>
                  <th className="py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {history.map((h) => (
                  <tr key={h.history_id}>
                    <td className="py-2 pr-3">{formatShortDate(h.changed_at) || h.changed_at}</td>
                    <td className="py-2 pr-3 font-semibold">
                      {h.brand} {h.model} — {h.variant_name}
                    </td>
                    <td className="py-2 pr-3">
                      {formatINR(h.old_price)} → <strong>{formatINR(h.new_price)}</strong>
                    </td>
                    <td
                      className={`py-2 pr-3 font-bold ${
                        h.change_amount < 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {h.change_amount >= 0 ? '+' : ''}
                      {formatINR(h.change_amount)} ({h.change_percent}%)
                    </td>
                    <td className="py-2 text-zinc-500">{h.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'runs' && (
        <div className="overflow-x-auto">
          {runs.length === 0 ? (
            <p className="text-xs text-zinc-500">No update runs logged yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                  <th className="py-2 pr-3">Ran At</th>
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Checked / Updated / Flagged / Unmatched</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {runs.map((r) => (
                  <tr key={r.run_id}>
                    <td className="py-2 pr-3">{formatShortDate(r.ran_at) || r.ran_at}</td>
                    <td className="py-2 pr-3 font-mono">{r.provider}</td>
                    <td className="py-2 pr-3 font-bold uppercase">{r.status}</td>
                    <td className="py-2 pr-3">
                      {r.checked_count} / {r.updated_count} / {r.flagged_count} / {r.unmatched_count}
                    </td>
                    <td className="py-2 text-zinc-500">{r.error_message || 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
