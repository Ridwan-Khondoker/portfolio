import Link from 'next/link';

/** Machines online, data freshness and open alerts as small chips. */
export function StatusChips({ online, total, synced, syncTone, alerts }: { online: number; total: number; synced: string; syncTone: 'ok' | 'warn' | 'bad' | 'off'; alerts: { critical: number; warning: number } }) {
  const dot = { ok: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-red-500', off: 'bg-slate-300' };
  const chip = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-paper px-2.5 py-1 text-[12px] text-body';
  const openCount = alerts.critical + alerts.warning;
  return (
    <>
      <Link href="/machines" className={`${chip} hover:border-line-strong`}>
        <span aria-hidden className={`h-2 w-2 rounded-full ${online === total ? dot.ok : dot.bad}`} />
        <strong className="font-semibold text-ink">
          {online}/{total}
        </strong>{' '}
        online
      </Link>
      <span className={chip} title="Last successful sync with Haha">
        <span aria-hidden className={`h-2 w-2 rounded-full ${dot[syncTone]}`} />
        Synced {synced}
      </span>
      <Link href="/alerts" className={`${chip} hover:border-line-strong ${alerts.critical ? 'border-[#fecaca] bg-danger-soft text-danger' : ''}`}>
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className={alerts.critical ? '' : 'text-muted'}>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
        </svg>
        {openCount ? (
          <>
            <strong className="font-semibold">{openCount}</strong> alert{openCount === 1 ? '' : 's'}
          </>
        ) : (
          'No alerts'
        )}
      </Link>
    </>
  );
}
