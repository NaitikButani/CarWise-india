/**
 * SECTION 1 SHOWCASE (BELOW NAVBAR): NEW & UPCOMING MODELS
 * Summarizes the sporty landing showcase right under the navbar:
 * 1. Tabs for New / Featured Models (`new_models`) and Upcoming Cars (`upcoming_cars`)
 * 2. Optional button to sync real car photos into MongoDB Atlas.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, Clock, ExternalLink, Flame, RefreshCw, Scale } from 'lucide-react';
import CarGalleryCarousel from '../../shared/CarGalleryCarousel';
import { formatLakhs } from '../../shared/format';
import { useCompare } from '../../shared/CompareContext';

function ShowcaseCard({ car, badgeText, badgeClass }) {
  const { selectedIds, toggleCompare } = useCompare();
  const isCompared = selectedIds.includes(car.id);

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-red-500/60 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <CarGalleryCarousel
          car={car}
          variant="card"
          heightClass="h-44"
          topLeftBadge={
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide shadow ${badgeClass}`}
            >
              {badgeText}
            </span>
          }
          bottomRightBadge={
            <span className="rounded-lg bg-zinc-950/80 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
              {car.fuel_type} • {car.specs.mileage_display}
            </span>
          }
        />

        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                {car.brand} {car.model}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {car.body_type} • {car.variant}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                MY {car.model_year || 2026} • {car.launch_date || 'On Sale'}
              </p>
            </div>
            <p className="shrink-0 text-right text-sm font-extrabold text-red-600 dark:text-red-400">
              {formatLakhs(car.ex_showroom_inr)}
            </p>
          </div>
          {!car.sold_in_india && (
            <span className="mt-1 inline-block rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              Not sold in India – converted price
            </span>
          )}
          <p className="mt-2 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
            {car.summary}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
        {car.catalog_status !== 'upcoming' && (
          <button
            type="button"
            onClick={() => toggleCompare(car.id)}
            className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
              isCompared
                ? 'border-red-600 bg-red-600/10 text-red-600 dark:text-red-400'
                : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            {isCompared ? 'Added' : 'Compare'}
          </button>
        )}
        <Link
          to={`/cars/${car.id}`}
          className="inline-flex flex-1 items-center justify-center rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-red-500 dark:hover:text-white"
        >
          View Specs
        </Link>
      </div>
    </article>
  );
}

export default function HomeShowcase({ showcase, onSyncPhotos, syncing }) {
  const [activeTab, setActiveTab] = useState('new');
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);

  if (!showcase) return null;

  const upcomingLaunches = showcase.upcoming_launches || [];
  const tabs = [
    { id: 'new', label: 'New & Featured', icon: Flame, count: showcase.new_models?.length || 0 },
    { id: 'upcoming', label: 'Upcoming Cars', icon: CalendarClock, count: upcomingLaunches.length || showcase.upcoming_cars?.length || 0 },
  ];

  const activeCars = activeTab === 'upcoming' ? showcase.upcoming_cars : showcase.new_models;
  const visibleLaunches = showAllUpcoming ? upcomingLaunches : upcomingLaunches.slice(0, 8);

  return (
    <section className="space-y-4">
      {/* Sporty Hero Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-zinc-200 bg-gradient-to-r from-zinc-900 via-zinc-900 to-red-950 p-5 text-white shadow-lg dark:border-zinc-800 sm:p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-red-400 ring-1 ring-red-500/40">
            <Flame className="h-3.5 w-3.5" />
            Under ₹15 Lakh • Real 10-Year Math
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Drive Smarter. Compare Specs, Reliability &amp; 10-Year Cost.
          </h1>
          <p className="mt-1 text-sm text-zinc-300">
            Explore new launches, upcoming Indian cars, and filter every brand, variant &amp; colour below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSyncPhotos}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-red-500 hover:text-white disabled:opacity-60"
            title="Fetch real car photos into MongoDB Atlas"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing Photos...' : 'Refresh Car Photos'}
          </button>
          <Link
            to="/buy"
            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-sm shadow-red-600/30 transition hover:bg-red-500"
          >
            Browse All Cars
          </Link>
        </div>
      </div>

        {/* Showcase Tabs: New / Upcoming */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wide transition ${
                  active
                    ? 'bg-red-600 text-white shadow-sm shadow-red-600/30'
                    : 'border border-zinc-200 bg-white text-zinc-700 hover:border-red-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                <span className="ml-1 rounded-full bg-black/15 px-1.5 py-0.5 text-[10px]">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

      {/* Showcase Grid */}
      {activeTab === 'upcoming' && upcomingLaunches.length > 0 ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleLaunches.map((item) => (
              <article
                key={item.launch_id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-500/60 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        item.confirmed
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {item.confirmed ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {item.publication_badge || (item.confirmed ? 'Confirmed Launch Window' : 'Expected / Reported')}
                    </span>
                    <span className="rounded-lg bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {item.expected_timing}
                    </span>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                        {item.brand} {item.model_name}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.body_type || item.segment}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-xs font-extrabold text-red-600 dark:text-red-400">
                      {item.announced_price_inr ? formatLakhs(item.announced_price_inr) : 'Price TBA'}
                    </p>
                  </div>

                  <p className="mt-2 line-clamp-3 text-xs text-zinc-600 dark:text-zinc-400">
                    {item.evidence}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  {item.linked_car_id && (
                    <Link
                      to={`/cars/${item.linked_car_id}`}
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-red-500 dark:hover:text-white"
                    >
                      View Flowchart
                    </Link>
                  )}
                  {item.source_url && (
                    <a
                      href={item.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      title="Open official/reported launch source"
                    >
                      Source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>

          {upcomingLaunches.length > 8 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllUpcoming((v) => !v)}
                className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-bold text-zinc-800 shadow-sm transition hover:border-red-500 hover:text-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                {showAllUpcoming
                  ? 'Show Fewer Upcoming Models'
                  : `Show All ${upcomingLaunches.length} Upcoming Launches`}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(activeCars || []).slice(0, 4).map((car) => {
            const badgeText =
              activeTab === 'upcoming'
                ? car.launch_note || 'Upcoming'
                : car.launch_note || `${car.brand}`;
            const badgeClass =
              activeTab === 'upcoming'
                ? 'bg-amber-500 text-zinc-950'
                : 'bg-red-600 text-white';
            return (
              <ShowcaseCard
                key={car.id}
                car={car}
                badgeText={badgeText}
                badgeClass={badgeClass}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
