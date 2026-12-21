'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { fmtUsd } from '@/lib/format';

/** Five steps of the neon violet over the card: pale to deep on light, dim to bright on dark (one hue, monotone). */
const SHADES = [20, 38, 56, 76, 100];

function level(v: number, breaks: number[]): number {
  if (v <= 0 || !breaks.length) return -1;
  let i = 0;
  while (i < breaks.length && v > breaks[i]!) i++;
  return Math.min(i, SHADES.length - 1);
}

type Tip = { x: number; y: number; title: string; value: string };

/** Category x month spend as a table of shaded cells (it doubles as the table view). Hover or tap for the figure. */
export function Heatmap({ months, labels, rows, breaks }: { months: string[]; labels: string[]; rows: { category: string; values: number[]; total: number }[]; breaks: number[] }) {
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  // On a narrow screen the table scrolls; start at the latest months, which matter most.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [months.length]);
  if (!rows.length) return <p className="text-sm text-muted">No expenses in this range, so there is nothing to map.</p>;
  const every = months.length > 18 ? 3 : months.length > 9 ? 2 : 1;

  const show = (e: React.PointerEvent<HTMLTableCellElement> | React.FocusEvent<HTMLTableCellElement>, title: string, value: string) => {
    const host = box.current?.getBoundingClientRect();
    const cell = e.currentTarget.getBoundingClientRect();
    if (!host) return;
    const x = cell.left - host.left + cell.width / 2;
    setTip({ x: Math.min(Math.max(x, 90), host.width - 90), y: cell.top - host.top, title, value });
  };

  return (
    <div ref={box} className="relative" onPointerLeave={() => setTip(null)}>
      <div ref={scroller} tabIndex={0} role="region" aria-label="Spend by category and month (scrolls sideways on small screens)" className="relative overflow-x-auto rounded-[8px] pb-1" onScroll={() => setTip(null)}>
        <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-[11.5px]">
          <caption className="sr-only">Spend by category and month</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[1] w-[150px] bg-paper-solid pr-2 text-left font-medium text-muted">
                Category
              </th>
              {labels.map((l, i) => (
                <th key={months[i]} scope="col" className="px-0 text-center font-normal whitespace-nowrap text-muted">
                  <span aria-hidden className={i % every === 0 ? '' : 'invisible'}>
                    {l}
                  </span>
                  <span className="sr-only">{l}</span>
                </th>
              ))}
              <th scope="col" className="pl-2 text-right font-medium text-muted">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={r.category}>
                <th scope="row" className="sticky left-0 z-[1] max-w-[120px] truncate bg-paper-solid pr-2 text-left font-normal text-body sm:max-w-[150px]" title={r.category}>
                  {r.category}
                </th>
                {r.values.map((v, i) => {
                  const lv = level(v, breaks);
                  const value = fmtUsd(v, { cents: true });
                  return (
                    <td
                      key={months[i]}
                      onPointerEnter={(e) => show(e, `${r.category} · ${labels[i]}`, value)}
                      onClick={(e) => show(e as unknown as React.PointerEvent<HTMLTableCellElement>, `${r.category} · ${labels[i]}`, value)}
                      className="heat-cell h-6 min-w-[18px] rounded-[5px] p-0"
                      style={{
                        // the fill-in wave runs diagonally from the top-left cell
                        ['--d' as string]: `${(ri + i) * 14}ms`,
                        ...(lv < 0
                          ? { boxShadow: 'inset 0 0 0 1px var(--color-line-soft)' }
                          : { background: `color-mix(in oklab, var(--color-heat) ${SHADES[lv]}%, transparent)` }),
                      }}
                    >
                      <span className="sr-only">{value}</span>
                    </td>
                  );
                })}
                <td className="tabular pl-2 text-right whitespace-nowrap text-ink">{fmtUsd(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11.5px] text-muted" aria-hidden>
        <span>Less</span>
        {SHADES.map((s, i) => (
          <span
            key={s}
            className="h-3 w-5 rounded-[3px]"
            style={{ background: `color-mix(in oklab, var(--color-heat) ${s}%, transparent)` }}
            title={i === 0 ? `up to ${fmtUsd(breaks[0] ?? 0)}` : i < breaks.length ? `${fmtUsd(breaks[i - 1]!)} – ${fmtUsd(breaks[i]!)}` : `over ${fmtUsd(breaks[breaks.length - 1] ?? 0)}`}
          />
        ))}
        <span>More</span>
        <span className="ml-2">Each shade holds about a fifth of the months with spend.</span>
      </div>
      {tip && (
        <div
          role="presentation"
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+8px)] rounded-[10px] border border-[var(--tip-border)] bg-[var(--tip-bg)] px-2.5 py-1.5 text-[12px] whitespace-nowrap text-[var(--tip-ink)] shadow-[var(--shadow-pop)] [--tip-bg:#111] [--tip-border:#111] [--tip-ink:#fff] dark:[--tip-bg:#232325] dark:[--tip-border:rgba(255,255,255,0.14)] dark:[--tip-ink:#f2f2f0]"
          style={{ left: tip.x, top: tip.y }}
        >
          <span className="block font-semibold">{tip.title}</span>
          <span className="tabular">{tip.value}</span>
        </div>
      )}
    </div>
  );
}
