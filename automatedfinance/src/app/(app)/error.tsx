'use client';

import Link from 'next/link';
import { useEffect } from 'react';

/** A page that failed to load keeps the top bar and offers a retry; nothing about the failure is shown to the user. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[page]', error.digest ?? error.message);
  }, [error]);
  return (
    <div className="surface mx-auto mt-6 max-w-[560px] p-6" role="alert">
      <h1 className="text-[18px] font-semibold text-ink">This page could not be loaded</h1>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-body">
        Something went wrong while reading the figures. No data was changed. Try again, and if it keeps happening, check Upload &amp; sync for a failed import.
      </p>
      {error.digest && <p className="mt-2 text-[12px] text-muted">Reference: {error.digest}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={reset} className="press cursor-pointer rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-on-ink">
          Try again
        </button>
        <Link href="/" className="press rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink hover:bg-kraft">
          Back to the dashboard
        </Link>
      </div>
    </div>
  );
}
