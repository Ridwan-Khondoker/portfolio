// Small shared pieces for the vending pages (server components unless noted).
import Link from 'next/link';
import type { ReactNode } from 'react';
import { RANGES, type Range } from '@/lib/server/analytics';
import { fmtPct } from '@/lib/time';
import { STATUS_LABEL, isPaidStatus } from '@/lib/haha/types';
import { inputClass } from '@/components/ui/Field';
import { buttonClass } from '@/components/ui/Button';

export { ProductThumb } from './ProductThumb';

export function PageHead({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {sub && <p className="mt-1 text-[13px] text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
    </div>
  );
}

/** Preset range pills plus a custom from/to form. Other query params (machine, status…) are kept. */
export function RangeBar({ range, path, keep = {} }: { range: Range; path: string; keep?: Record<string, string | undefined> }) {
  const base = Object.fromEntries(Object.entries(keep).filter(([, v]) => v)) as Record<string, string>;
  const href = (key: string) => `${path}?${new URLSearchParams({ ...base, range: key })}`;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2 print:hidden">
      <div role="group" aria-label="Date range" className="flex flex-wrap gap-1 rounded-xl border border-line bg-paper p-1">
        {RANGES.map((r) => (
          <Link
            key={r.key}
            href={href(r.key)}
            aria-current={range.key === r.key ? 'true' : undefined}
            className={`rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium ${range.key === r.key ? 'bg-ink text-white' : 'text-body hover:bg-line-soft'}`}
          >
            {r.label}
          </Link>
        ))}
      </div>
      <form method="get" action={path} className="flex flex-wrap items-center gap-1.5">
        {Object.entries(base).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <label className="sr-only" htmlFor="range-from">
          From
        </label>
        <input id="range-from" type="date" name="from" defaultValue={range.from} className={`${inputClass} w-auto! py-1.5! text-[12.5px]`} />
        <span className="text-muted" aria-hidden>
          –
        </span>
        <label className="sr-only" htmlFor="range-to">
          To
        </label>
        <input id="range-to" type="date" name="to" defaultValue={range.to} className={`${inputClass} w-auto! py-1.5! text-[12.5px]`} />
        <button type="submit" className={buttonClass('ghost', 'sm')}>
          Apply
        </button>
      </form>
    </div>
  );
}

/** Change vs the previous period as a small signed pill (text + arrow, never colour alone). */
export function Delta({ value, invert = false, suffix = 'vs prev.', fallback = 'Nothing to compare yet' }: { value: number | null; invert?: boolean; suffix?: string; fallback?: ReactNode }) {
  if (value === null) return <span className="text-muted">{fallback}</span>;
  const up = value > 0.0005;
  const down = value < -0.0005;
  const good = invert ? down : up;
  const bad = invert ? up : down;
  return (
    <span className={good ? 'text-signal' : bad ? 'text-danger' : 'text-muted'}>
      <span aria-hidden>{up ? '▲' : down ? '▼' : '•'}</span> {up ? '+' : ''}
      {fmtPct(value)} <span className="text-muted">{suffix}</span>
    </span>
  );
}

export function OnlinePill({ online, removed = false }: { online: boolean; removed?: boolean }) {
  if (removed) return <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-line-soft px-2 py-0.5 text-[11.5px] font-semibold text-muted">Removed</span>;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] font-semibold ${online ? 'border-[#a7f3d0] bg-signal-soft text-signal' : 'border-[#fecaca] bg-danger-soft text-danger'}`}
    >
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-emerald-500' : 'bg-red-500'}`} />
      {online ? 'Online' : 'Offline'}
    </span>
  );
}

/** Stock figure with its state in words: Empty / Low / OK / Count off. */
export function StockBadge({ stock, par }: { stock: number; par: number }) {
  const [cls, text] =
    stock < 0
      ? ['border-line bg-line-soft text-muted', 'Count off']
      : stock === 0
        ? ['border-[#fecaca] bg-danger-soft text-danger', 'Empty']
        : stock <= par
          ? ['border-amber-ring bg-gold-soft text-amber-strong', 'Low']
          : ['border-[#a7f3d0] bg-signal-soft text-signal', 'OK'];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${cls}`} title={stock < 0 ? 'Haha recorded more sales than stock: real stock unknown until it is recounted' : undefined}>
      <span className="tabular">{stock}</span> · {text}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: 'CRITICAL' | 'WARNING' | 'INFO' }) {
  const map = {
    CRITICAL: ['border-[#fecaca] bg-danger-soft text-danger', 'Critical'],
    WARNING: ['border-amber-ring bg-gold-soft text-amber-strong', 'Warning'],
    INFO: ['border-[#bfdbfe] bg-info-soft text-info', 'Info'],
  } as const;
  const [cls, text] = map[severity];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{text}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line-strong bg-kraft px-4 py-8 text-center text-sm text-muted">{children}</p>;
}

export function MachineSwatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />;
}

export const th = 'px-3 py-2 text-left text-[11.5px] font-semibold text-muted whitespace-nowrap';
export const td = 'px-3 py-2 align-middle';
export const tableWrap = 'overflow-x-auto rounded-xl border border-line bg-paper';
export const rowCls = 'border-t border-line-soft hover:bg-kraft';

export function StatusTag({ status, refunded = false }: { status: string; refunded?: boolean }) {
  const paid = isPaidStatus(status);
  const cls = refunded
    ? 'border-[#ddd6fe] bg-resident-soft text-resident'
    : paid
      ? 'border-[#a7f3d0] bg-signal-soft text-signal'
      : status === 'NOT_CONSUMED'
        ? 'border-line bg-line-soft text-muted'
        : 'border-[#fecaca] bg-danger-soft text-danger';
  return <span className={`inline-flex whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{refunded ? 'Refunded' : STATUS_LABEL[status] || status}</span>;
}
