'use client';

import { AnimatePresence, motion } from 'motion/react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useTransition, type ReactNode } from 'react';
import { addMonths, monthLabel } from '@/lib/months';
import { POP, usePopover } from '@/components/shell/usePopover';
import { useDashboard } from './DashboardState';

type Option = { key: string; label: string };

/** Segmented control; the ink background slides to the chosen option. */
export function Segmented({ id, label, options, value, onChange }: { id: string; label: string; options: Option[]; value: string; onChange: (key: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="no-scrollbar flex w-max max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-hairline bg-paper p-1">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.key)}
            className={`press relative shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${on ? 'text-on-ink' : 'text-muted hover:text-ink'}`}
          >
            {on && <motion.span layoutId={`seg-${id}`} aria-hidden className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const selectCls =
  'w-full rounded-[12px] border border-line bg-paper px-3 py-2 text-[13px] text-ink hover:border-line-strong focus:border-ink focus:ring-2 focus:ring-ink/15 focus:outline-none dark:[&>option]:bg-pop';

export function DashboardFilters({
  start,
  end,
  department,
  category,
  status,
  departments,
  categories,
  firstMonth,
  current,
  fyStart,
  note,
  exportHref,
  children,
}: {
  start: string;
  end: string;
  department: string;
  category: string;
  status: string;
  departments: string[];
  categories: string[];
  firstMonth: string;
  current: string;
  fyStart: string;
  note: string;
  /** Left out on the sample dashboard, which has nothing to export. */
  exportHref?: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const { setPending } = useDashboard();
  const more = usePopover();
  const custom = usePopover();

  useEffect(() => setPending(pending), [pending, setPending]);

  function apply(changes: Record<string, string | null>) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (!v || v === 'All') q.delete(k);
      else q.set(k, v);
    }
    q.delete('page');
    q.delete('denied');
    startTransition(() => router.replace(`${path}${q.size ? `?${q}` : ''}`, { scroll: false }));
  }

  const presets = [
    { key: 'all', label: 'All data', start: firstMonth, end: current },
    { key: 'fy', label: 'Fiscal year to date', start: fyStart, end: current },
    { key: '12m', label: 'Last 12 months', start: addMonths(current, -11), end: current },
  ];
  const preset = presets.find((p) => p.start === start && p.end === end)?.key ?? 'custom';
  const extra = (category !== 'All' ? 1 : 0) + (status !== 'All' ? 1 : 0);
  const changed = department !== 'All' || extra > 0 || preset !== 'all';

  return (
    <section aria-label="Filters" aria-busy={pending} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented id="dept" label="Business" options={[{ key: 'All', label: 'All businesses' }, ...departments.map((d) => ({ key: d, label: d }))]} value={department} onChange={(k) => apply({ dept: k })} />
        <div className="ml-auto flex max-w-full min-w-0 flex-wrap items-center gap-2">
          <Segmented
            id="range"
            label="Date range"
            options={[...presets.map((p) => ({ key: p.key, label: p.label })), { key: 'custom', label: preset === 'custom' ? `${monthLabel(start)} – ${monthLabel(end)}` : 'Custom' }]}
            value={preset}
            onChange={(k) => {
              if (k === 'custom') return custom.setOpen(true);
              const p = presets.find((x) => x.key === k)!;
              apply(k === 'all' ? { start: null, end: null } : { start: p.start, end: p.end });
            }}
          />
          <div ref={custom.root} className="relative">
            <AnimatePresence>
              {custom.open && (
                <motion.form
                  {...POP}
                  id={custom.panelId}
                  aria-label="Custom date range"
                  className="absolute right-0 z-30 mt-6 grid w-[280px] origin-top-right gap-3 rounded-[16px] border border-line bg-pop p-3 shadow-[var(--shadow-pop)]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const s = String(fd.get('start') || start);
                    const en = String(fd.get('end') || end);
                    custom.close();
                    apply(s <= en ? { start: s, end: en } : { start: en, end: s });
                  }}
                >
                  <label className="grid gap-1 text-[12px] font-medium text-muted">
                    Start month
                    <input name="start" type="month" defaultValue={start} className={selectCls} autoFocus />
                  </label>
                  <label className="grid gap-1 text-[12px] font-medium text-muted">
                    End month
                    <input name="end" type="month" defaultValue={end} className={selectCls} />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => custom.close(true)} className="press cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-ink hover:bg-line-soft">
                      Cancel
                    </button>
                    <button type="submit" className="press cursor-pointer rounded-full bg-ink px-3.5 py-1.5 text-[12.5px] font-semibold text-on-ink">
                      Apply
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div ref={more.root} className="relative">
          <button
            type="button"
            {...more.buttonProps}
            className="press inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold text-ink hover:bg-kraft"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
            More filters
            {extra > 0 && <span className="tabular grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ink px-1 text-[10.5px] text-on-ink">{extra}</span>}
          </button>
          <AnimatePresence>
            {more.open && (
              <motion.div
                {...POP}
                id={more.panelId}
                className="absolute left-0 z-30 mt-2 grid w-[280px] origin-top-left gap-3 rounded-[16px] border border-line bg-pop p-3 shadow-[var(--shadow-pop)]"
              >
                <label className="grid gap-1 text-[12px] font-medium text-muted">
                  Category
                  <select className={selectCls} value={category} onChange={(e) => apply({ cat: e.target.value })}>
                    <option>All</option>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-[12px] font-medium text-muted">
                  Payment status
                  <select className={selectCls} value={status} onChange={(e) => apply({ status: e.target.value })}>
                    <option>All</option>
                    <option>Paid</option>
                    <option>Pending</option>
                    <option>Overdue</option>
                    <option>Not recorded</option>
                  </select>
                </label>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {changed && (
          <button
            type="button"
            onClick={() => startTransition(() => router.replace(path, { scroll: false }))}
            className="press cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-ink hover:bg-line-soft"
          >
            Reset filters
          </button>
        )}
        <p className="min-w-0 flex-1 text-[12px] text-muted">
          {note}
          {pending && <span className="ml-1">· updating…</span>}
        </p>
        {exportHref && (
          <a href={exportHref} className="press inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold text-ink hover:bg-kraft">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
            </svg>
            Export
          </a>
        )}
        {children}
      </div>
    </section>
  );
}
