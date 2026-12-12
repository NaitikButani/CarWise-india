/**
 * SECTION 10: FREE GLOBAL CAR DIRECTORY (NHTSA vPIC API)
 * Lets users browse worldwide car manufacturers (BMW, Ferrari, Lamborghini,
 * Rolls-Royce, Mazda, Subaru, etc.) and import any model into MongoDB Atlas
 * with USD->INR conversion and automatic Wikipedia photo lookup.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Globe2, Plus, Search } from 'lucide-react';
import { api } from '../../shared/api';
import { formatLakhs } from '../../shared/format';

export default function GlobalDirectorySection() {
  const [makeQuery, setMakeQuery] = useState('');
  const [makes, setMakes] = useState([]);
  const [totalMakes, setTotalMakes] = useState(0);
  const [selectedMake, setSelectedMake] = useState('BMW');
  const [models, setModels] = useState([]);
  const [loadingMakes, setLoadingMakes] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);

  const [importConfig, setImportConfig] = useState({
    fuel_type: 'Petrol',
    body_type: 'SUV',
    international_price_usd: 35000,
    import_multi_trims: true,
  });
  const [importingModel, setImportingModel] = useState('');
  const [importedCar, setImportedCar] = useState(null);
  const [error, setError] = useState('');

  // Load worldwide passenger/SUV brands from NHTSA vPIC
  useEffect(() => {
    setLoadingMakes(true);
    const timer = setTimeout(() => {
      api
        .getGlobalMakes(makeQuery)
        .then((res) => {
          setMakes(res.makes);
          setTotalMakes(res.total);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoadingMakes(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [makeQuery]);

  // Load all models worldwide when a make is selected
  useEffect(() => {
    if (!selectedMake) return;
    setLoadingModels(true);
    setError('');
    api
      .getGlobalModels(selectedMake)
      .then((res) => setModels(res.models))
      .catch((err) => setError(err.message))
      .finally(() => setLoadingModels(false));
  }, [selectedMake]);

  const handleImport = async (modelName) => {
    setImportingModel(modelName);
    setError('');
    setImportedCar(null);
    try {
      const car = await api.importGlobalCar({
        brand: selectedMake,
        model: modelName,
        ...importConfig,
      });
      setImportedCar(car);
    } catch (err) {
      setError(err.message);
    } finally {
      setImportingModel('');
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600/15 text-red-600 dark:text-red-400">
              <Globe2 className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white">
                Global Car Directory (Free NHTSA vPIC API)
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Browse {totalMakes} worldwide manufacturers &amp; all their models. Click any model
                to import it into MongoDB Atlas with converted INR pricing.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <select
              value={importConfig.fuel_type}
              onChange={(e) => setImportConfig((p) => ({ ...p, fuel_type: e.target.value }))}
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1 font-semibold dark:border-zinc-700 dark:bg-zinc-900"
            >
              {['Petrol', 'Diesel', 'EV', 'Strong Hybrid', 'Mild Hybrid', 'Plug-in Hybrid'].map(
                (f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                )
              )}
            </select>
            <select
              value={importConfig.body_type}
              onChange={(e) => setImportConfig((p) => ({ ...p, body_type: e.target.value }))}
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1 font-semibold dark:border-zinc-700 dark:bg-zinc-900"
            >
              {['Hatchback', 'Sedan', 'Compact SUV', 'SUV', 'MPV', 'Coupe'].map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 font-semibold">
              <span>USD $</span>
              <input
                type="number"
                step="1000"
                value={importConfig.international_price_usd}
                onChange={(e) =>
                  setImportConfig((p) => ({
                    ...p,
                    international_price_usd: Number(e.target.value) || 35000,
                  }))
                }
                className="w-20 rounded-lg border border-zinc-200 bg-white px-2 py-1 font-bold dark:border-zinc-700 dark:bg-zinc-900"
              />
            </label>
            <label className="flex items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={importConfig.import_multi_trims}
                onChange={(e) =>
                  setImportConfig((p) => ({ ...p, import_multi_trims: e.target.checked }))
                }
                className="accent-red-600"
              />
              <span>3 Trims (Base/Mid/Top)</span>
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {importedCar && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            <span>
              Imported <strong>{importedCar.brand} {importedCar.model}</strong> ({formatLakhs(importedCar.ex_showroom_inr)} •{' '}
              {importedCar.price_label}) into MongoDB Atlas!
            </span>
          </div>
          <Link
            to={`/cars/${importedCar.id}`}
            className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
          >
            Open Car Details →
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Column 1: Brand List */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={makeQuery}
              onChange={(e) => setMakeQuery(e.target.value)}
              placeholder="Filter brands (e.g. Ferrari, Mazda, Audi)"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
            {loadingMakes ? (
              <p className="p-3 text-xs text-zinc-500">Loading global brands...</p>
            ) : (
              makes.map((make) => (
                <button
                  key={make}
                  type="button"
                  onClick={() => setSelectedMake(make)}
                  className={`w-full rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${
                    selectedMake.toLowerCase() === make.toLowerCase()
                      ? 'bg-red-600 text-white'
                      : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  {make}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Column 2 & 3: All Models for Selected Brand */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              {selectedMake} Models Worldwide ({models.length})
            </h2>
            <span className="text-xs text-zinc-500">Source: NHTSA vPIC</span>
          </div>

          {loadingModels ? (
            <p className="text-sm text-zinc-500">Fetching models for {selectedMake}...</p>
          ) : models.length === 0 ? (
            <p className="text-sm text-zinc-500">No models returned for this brand.</p>
          ) : (
            <div className="grid max-h-[420px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {models.map((modelName) => (
                <div
                  key={modelName}
                  className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {selectedMake} {modelName}
                  </span>
                  <button
                    type="button"
                    disabled={importingModel === modelName}
                    onClick={() => handleImport(modelName)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-red-600 disabled:opacity-50 dark:bg-red-600 dark:hover:bg-red-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {importingModel === modelName ? 'Adding...' : 'Import'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
