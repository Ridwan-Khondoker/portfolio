'use client';

/* eslint-disable @next/next/no-img-element -- Haha's product pictures */
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** A product picture from Haha's CDN that steps aside (shows `fallback`) when the CDN doesn't have it. */
export function SafeImg({ src, className, fallback = null }: { src: string; className?: string; fallback?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // An image that failed before hydration never fires onError for React: check once mounted.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  if (failed) return <>{fallback}</>;
  return <img ref={ref} className={className} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}
