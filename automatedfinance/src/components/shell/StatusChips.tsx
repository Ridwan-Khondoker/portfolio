'use client';

import { usePathname } from 'next/navigation';

export type SyncChip = { text: string; tone: 'ok' | 'warn' | 'bad' | 'off' };

/** As-of date, last import and Google sync status as small chips. */
export function StatusChips({ asOf, asOfFixed, imported, sync }: { asOf: string; asOfFixed: boolean; imported: string; sync: SyncChip }) {
  const dot = { ok: 'bg-signal', warn: 'bg-amber', bad: 'bg-danger', off: 'bg-line-strong' }[sync.tone];
  const chip = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-paper px-2.5 py-1 text-[12px] text-body';
  return (
    <>
      <span className={chip} title={asOfFixed ? 'As-of date fixed in Settings' : 'As-of date follows today'}>
        {/* A live ping while the as-of date follows today; still when it is fixed in Settings. */}
        <span aria-hidden className={`relative h-2 w-2 rounded-full bg-brand ${asOfFixed ? '' : 'ping ping-slow'}`} />
        As of <strong className="font-semibold text-ink">{asOf}</strong>
      </span>
      <span className={chip}>
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="text-muted">
          <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
        </svg>
        Imported {imported}
      </span>
      <span className={chip}>
        <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />
        Sync: {sync.text}
      </span>
    </>
  );
}

/** The chips row on every page except the dashboard, whose header shows them itself. */
export function PageMeta(props: Parameters<typeof StatusChips>[0]) {
  const path = usePathname();
  if (path === '/') return null;
  return (
    <div className="mb-5 flex flex-wrap gap-2 sm:justify-end">
      <StatusChips {...props} />
    </div>
  );
}
