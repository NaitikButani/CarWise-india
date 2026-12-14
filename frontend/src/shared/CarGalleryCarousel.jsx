/**
 * REUSABLE SWIPEABLE CAR GALLERY CAROUSEL
 * Allows users to swipe (touch or mouse drag), click arrows, or tap dots inside EVERY car card
 * and on the Car Details page to inspect Exterior, Interior, Showroom Walkaround, and Dealership photos.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { CarFront, ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { resolveMediaUrl } from './api';

const CATEGORY_LABELS = {
  all: 'All Photos',
  exterior: 'Exterior',
  interior: 'Interior',
  showroom: 'Showroom',
  dealership: 'Dealership',
  details: 'Details',
};

const CATEGORY_BADGE_STYLES = {
  interior: 'bg-indigo-600/90 text-white',
  showroom: 'bg-red-600/90 text-white',
  dealership: 'bg-amber-500/95 text-zinc-950',
  details: 'bg-emerald-600/90 text-white',
  exterior: 'bg-zinc-950/75 text-white',
};

export default function CarGalleryCarousel({
  car,
  variant = 'card', // 'card' | 'detail'
  heightClass = 'h-44',
  topLeftBadge = null,
  topRightBadge = null,
  bottomRightBadge = null,
}) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [index, setIndex] = useState(0);
  const [failedMap, setFailedMap] = useState({});
  const [ytFallbackMap, setYtFallbackMap] = useState({});
  const pointerStartX = useRef(null);

  // Combine car.gallery with fallback car.image_url so every car always has a gallery array
  const allPhotos = useMemo(() => {
    if (!car) return [];
    const list = Array.isArray(car.gallery) ? [...car.gallery] : [];
    if (list.length === 0 && car.image_url) {
      list.push({
        image_id: `hero-${car.id}`,
        image_url: car.image_url,
        category: 'exterior',
        title: `${car.brand} ${car.model}`,
        source: car.photo_source || 'brand_json',
      });
    }
    return list;
  }, [car]);

  // Reset carousel index when car or selected category changes
  useEffect(() => {
    setIndex(0);
  }, [car?.id, activeCategory]);

  const categoriesPresent = useMemo(() => {
    const counts = { all: allPhotos.length };
    allPhotos.forEach((p) => {
      const cat = p.category || 'exterior';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [allPhotos]);

  const photos = useMemo(() => {
    if (variant !== 'detail' || activeCategory === 'all') return allPhotos;
    return allPhotos.filter((p) => (p.category || 'exterior') === activeCategory);
  }, [allPhotos, activeCategory, variant]);

  const safeIndex = photos.length > 0 ? Math.min(index, photos.length - 1) : 0;
  const activePhoto = photos[safeIndex] || null;
  const hasMultiple = photos.length > 1;

  const getDisplaySrc = (photo) => {
    if (!photo?.image_url) return '';
    if (ytFallbackMap[photo.image_id] && photo.image_url.includes('maxresdefault.jpg')) {
      return photo.image_url.replace('maxresdefault.jpg', 'hqdefault.jpg');
    }
    return resolveMediaUrl(photo.image_url);
  };

  const handleImageError = (photo) => {
    if (!photo) return;
    if (photo.image_url?.includes('maxresdefault.jpg') && !ytFallbackMap[photo.image_id]) {
      setYtFallbackMap((prev) => ({ ...prev, [photo.image_id]: true }));
      return;
    }
    setFailedMap((prev) => ({ ...prev, [photo.image_id]: true }));
  };

  const goPrev = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!hasMultiple) return;
    setIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const goNext = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!hasMultiple) return;
    setIndex((prev) => (prev + 1) % photos.length);
  };

  // Touch & mouse horizontal swipe support
  const onTouchStart = (e) => {
    pointerStartX.current = e.touches?.[0]?.clientX ?? null;
  };
  const onTouchEnd = (e) => {
    if (pointerStartX.current === null || !hasMultiple) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== 'number') return;
    const delta = endX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(delta) >= 32) {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  const onMouseDown = (e) => {
    pointerStartX.current = e.clientX;
  };
  const onMouseUp = (e) => {
    if (pointerStartX.current === null || !hasMultiple) return;
    const delta = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(delta) >= 40) {
      if (delta < 0) goNext(e);
      else goPrev(e);
    }
  };

  const activeSrc = getDisplaySrc(activePhoto);
  const isFailed = !activePhoto || !activeSrc || failedMap[activePhoto.image_id];
  const activeCat = activePhoto?.category || 'exterior';

  return (
    <div className="space-y-3">
      {/* Detail-only category filter tabs (All / Exterior / Interior / Showroom / Dealership) */}
      {variant === 'detail' && allPhotos.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {['all', 'exterior', 'interior', 'showroom', 'dealership', 'details']
            .filter((cat) => (categoriesPresent[cat] || 0) > 0)
            .map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  activeCategory === cat
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                }`}
              >
                {CATEGORY_LABELS[cat]} ({categoriesPresent[cat]})
              </button>
            ))}
        </div>
      )}

      {/* Main Swipeable Viewport */}
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onMouseDown={onMouseDown}
        onMouseUp={onMouseUp}
        className={`group/carousel relative select-none overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${
          variant === 'detail' ? 'rounded-2xl' : ''
        } ${heightClass} ${hasMultiple ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        {isFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center text-zinc-400 dark:text-zinc-500">
            <CarFront className="h-9 w-9 opacity-60" />
            <span className="mt-1 text-[11px] font-semibold">No verified photo available</span>
          </div>
        ) : (
          <img
            src={activeSrc}
            alt={activePhoto?.title || `${car?.brand} ${car?.model}`}
            draggable={false}
            loading="lazy"
            onError={() => handleImageError(activePhoto)}
            className="h-full w-full object-cover transition duration-300"
          />
        )}

        {/* Top-left badge or photo category pill */}
        {topLeftBadge ? (
          <div className="pointer-events-none absolute left-3 top-3">{topLeftBadge}</div>
        ) : (
          activePhoto && (
            <span
              className={`pointer-events-none absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide backdrop-blur ${
                CATEGORY_BADGE_STYLES[activeCat] || CATEGORY_BADGE_STYLES.exterior
              }`}
            >
              {CATEGORY_LABELS[activeCat] || 'Photo'}
            </span>
          )
        )}

        {/* Top-right badge or photo counter */}
        {topRightBadge ? (
          <div className="pointer-events-none absolute right-3 top-3">{topRightBadge}</div>
        ) : (
          hasMultiple && (
            <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-zinc-950/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
              <Images className="h-3 w-3" />
              {safeIndex + 1}/{photos.length}
            </span>
          )
        )}

        {/* Bottom-right optional overlay (e.g. fuel/mileage pill on showcase cards) */}
        {bottomRightBadge && (
          <div className="pointer-events-none absolute bottom-8 right-2">{bottomRightBadge}</div>
        )}

        {/* Swipe Arrows */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-zinc-950/65 p-1.5 text-white opacity-85 shadow backdrop-blur transition hover:bg-red-600 sm:opacity-0 sm:group-hover/carousel:opacity-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-zinc-950/65 p-1.5 text-white opacity-85 shadow backdrop-blur transition hover:bg-red-600 sm:opacity-0 sm:group-hover/carousel:opacity-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* Bottom swipe pagination dots + counter hint */}
            <div className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1.5 px-3">
              <div className="flex items-center gap-1 rounded-full bg-zinc-950/55 px-2 py-1 backdrop-blur">
                {photos.slice(0, 8).map((p, idx) => (
                  <button
                    key={p.image_id}
                    type="button"
                    aria-label={`View photo ${idx + 1}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIndex(idx);
                    }}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeIndex ? 'w-4 bg-red-500' : 'w-1.5 bg-white/60 hover:bg-white'
                    }`}
                  />
                ))}
                {photos.length > 8 && (
                  <span className="ml-0.5 text-[9px] font-bold text-white/80">+{photos.length - 8}</span>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Detail view caption + scrollable thumbnail strip */}
      {variant === 'detail' && activePhoto && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="truncate font-medium text-zinc-700 dark:text-zinc-300">
              {activePhoto.title || `${car?.brand} ${car?.model}`}
            </span>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase dark:bg-zinc-800">
              Source: {activePhoto.source?.replace('_', ' ') || 'verified'}
            </span>
          </div>

          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((p, idx) => {
                const thumbSrc = getDisplaySrc(p);
                const thumbFailed = !thumbSrc || failedMap[p.image_id];
                return (
                  <button
                    key={p.image_id}
                    type="button"
                    onClick={() => setIndex(idx)}
                    className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                      idx === safeIndex
                        ? 'border-red-600 ring-2 ring-red-500/30'
                        : 'border-zinc-200 opacity-75 hover:opacity-100 dark:border-zinc-700'
                    }`}
                    title={`${CATEGORY_LABELS[p.category] || 'Photo'}: ${p.title || ''}`}
                  >
                    {thumbFailed ? (
                      <div className="flex h-full w-full items-center justify-center bg-zinc-200 dark:bg-zinc-800">
                        <CarFront className="h-4 w-4 text-zinc-400" />
                      </div>
                    ) : (
                      <img
                        src={thumbSrc}
                        alt={p.title || 'Car photo'}
                        loading="lazy"
                        onError={() => handleImageError(p)}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-zinc-950/75 py-0.5 text-center text-[9px] font-bold uppercase text-white">
                      {CATEGORY_LABELS[p.category] || 'Photo'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
