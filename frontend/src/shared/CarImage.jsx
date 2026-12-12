/**
 * SHARED CAR IMAGE COMPONENT WITH CLEAN PLACEHOLDER
 * Ensures every car shows its exact matched photo if stored in the database,
 * or renders a clean placeholder if no photo is available (or if loading fails).
 * Never falls back to a photo of a different car.
 */

import { useState } from 'react';
import { CarFront } from 'lucide-react';

export default function CarImage({ src, alt, className = 'h-40 w-full object-cover' }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-zinc-100 text-zinc-400 dark:bg-zinc-900 dark:text-zinc-500 ${className}`}
      >
        <CarFront className="h-9 w-9 opacity-60" />
        <span className="mt-1 text-[11px] font-semibold">No verified photo available</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
