'use client';

import { useEffect, useRef, useState } from 'react';

/** Product photo from Haha's CDN; a lettered tile when there's no image or it fails to load. */
export function ProductThumb({ src, name, size = 36 }: { src: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // An image that failed before React hydrated never fires onError for us: check its state once mounted.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  const letter = (name.match(/[A-Za-z0-9]/)?.[0] ?? '?').toUpperCase();
  if (!src || failed) {
    return (
      <span aria-hidden className="grid shrink-0 place-items-center rounded-lg bg-line-soft text-[12px] font-semibold text-muted" style={{ width: size, height: size }}>
        {letter}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote CDN thumbnails, no optimisation server needed
    <img ref={ref} src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="shrink-0 rounded-lg border border-line-soft bg-paper object-contain" style={{ width: size, height: size }} />
  );
}
