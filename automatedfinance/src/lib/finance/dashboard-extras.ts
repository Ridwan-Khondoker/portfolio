// Display-only figures for the dashboard widgets, derived from the same counted rows and filters as
// computeDashboard() (src/lib/finance/dashboard.ts), which stays the single source for every headline number.
// Nothing here changes a business rule: these are comparisons and breakdowns of figures already on the page.
import { Decimal, ZERO, cents } from '@/lib/money';
import { addMonths } from '@/lib/months';
import { totalsRows } from './derive';
import type { DashboardResult, Filters } from './dashboard';
import type { DerivedExpense, RevenueFact } from './types';

export interface DashboardExtras {
  /** The window of the same length just before the selected range. */
  previous: { start: string; end: string; months: number };
  /** Change vs that window; null unless the data covers every month of it. */
  change: { total: number | null; revenue: number | null; netProfit: number | null };
  /** Net profit by month for the range: P&L revenue minus expenses (business filter only, like Net profit). */
  profitSeries: { month: string; revenue: number; expenses: number; profit: number }[];
  /** Expenses for the six months up to the as-of month (the current-month tile's mini bars). */
  recentMonths: { month: string; amount: number }[];
  /** Category x month spend for the range: the largest categories, the rest folded into "All other". */
  heatmap: { months: string[]; rows: { category: string; values: number[]; total: number }[]; breaks: number[] };
}

const HEATMAP_ROWS = 8;

function pctChange(cur: Decimal, prev: Decimal, hasPrev: boolean): number | null {
  if (!hasPrev || prev.isZero()) return null;
  return cur.minus(prev).div(prev.abs()).toNumber();
}

export function computeDashboardExtras(args: { rows: DerivedExpense[]; revenue: RevenueFact[]; filters: Filters; d: DashboardResult }): DashboardExtras {
  const { filters: f, d } = args;
  const s = d.months[0]!;
  const e = d.months[d.months.length - 1]!;
  const n = d.months.length;
  const ps = addMonths(s, -n);
  const pe = addMonths(s, -1);
  const between = (m: string | null, a: string, b: string) => !!m && m >= a && m <= b;

  const counted = totalsRows(args.rows);
  const okDept = (r: { department: string | null }) => f.department === 'All' || r.department === f.department;
  const filt = counted.filter((r) => okDept(r) && (f.category === 'All' || r.category === f.category) && (f.status === 'All' || r.status === f.status));
  const deptRows = counted.filter(okDept);
  const rev = args.revenue.filter((r) => okDept(r) && r.amount !== null);
  const sum = (arr: DerivedExpense[]) => arr.reduce((a, r) => a.plus(r.amountUsd!), ZERO);
  const sumRev = (arr: RevenueFact[]) => arr.reduce((a, r) => a.plus(r.amount!), ZERO);

  // Previous window, filtered exactly like the selected range.
  const prevFilt = filt.filter((r) => between(r.month, ps, pe));
  const prevDept = deptRows.filter((r) => between(r.month, ps, pe));
  const prevRev = rev.filter((r) => between(r.month, ps, pe));
  const curTotal = sum(filt.filter((r) => between(r.month, s, e)));
  const curRev = sumRev(rev.filter((r) => between(r.month, s, e)));
  const curProfit = curRev.minus(sum(deptRows.filter((r) => between(r.month, s, e))));
  const prevProfit = sumRev(prevRev).minus(sum(prevDept));
  // Compare only with a window the data fully covers: a partly loaded period would make any change meaningless.
  const prevMonths = Array.from({ length: n }, (_, i) => addMonths(ps, i));
  const expenseMonths = new Set(counted.map((r) => r.month));
  const revenueMonths = new Set(args.revenue.filter((r) => r.amount !== null).map((r) => r.month));
  const expCovered = prevMonths.every((m) => expenseMonths.has(m));
  const revCovered = prevMonths.every((m) => revenueMonths.has(m));

  const profitSeries = d.months.map((m) => {
    const r = sumRev(rev.filter((x) => x.month === m));
    const x = sum(deptRows.filter((row) => row.month === m));
    return { month: m, revenue: cents(r), expenses: cents(x), profit: cents(r.minus(x)) };
  });

  const recentMonths = Array.from({ length: 6 }, (_, i) => addMonths(d.current, i - 5)).map((m) => ({ month: m, amount: cents(sum(filt.filter((r) => r.month === m))) }));

  // Heatmap: same rows as the category breakdown, by month.
  const inRange = filt.filter((r) => between(r.month, s, e));
  const byCat = new Map<string, Map<string, Decimal>>();
  for (const r of inRange) {
    const m = byCat.get(r.category) ?? new Map<string, Decimal>();
    m.set(r.month!, (m.get(r.month!) ?? ZERO).plus(r.amountUsd!));
    byCat.set(r.category, m);
  }
  const totals = [...byCat.entries()].map(([category, m]) => ({ category, m, total: [...m.values()].reduce((a, v) => a.plus(v), ZERO) })).sort((a, b) => b.total.cmp(a.total));
  const top = totals.slice(0, HEATMAP_ROWS);
  const rest = totals.slice(HEATMAP_ROWS);
  const rowsOut = top.map((t) => ({ category: t.category, values: d.months.map((m) => cents(t.m.get(m) ?? ZERO)), total: cents(t.total) }));
  if (rest.length)
    rowsOut.push({
      category: 'All other',
      values: d.months.map((m) => cents(rest.reduce((a, t) => a.plus(t.m.get(m) ?? ZERO), ZERO))),
      total: cents(rest.reduce((a, t) => a.plus(t.total), ZERO)),
    });
  const positives = rowsOut.flatMap((r) => r.values.filter((v) => v > 0)).sort((a, b) => a - b);
  const q = (p: number) => positives[Math.min(positives.length - 1, Math.floor(p * positives.length))] ?? 0;
  const breaks = positives.length ? [q(0.2), q(0.4), q(0.6), q(0.8)] : [];

  return {
    previous: { start: ps, end: pe, months: n },
    change: {
      total: pctChange(curTotal, sum(prevFilt), expCovered && prevFilt.length > 0),
      revenue: pctChange(curRev, sumRev(prevRev), revCovered && prevRev.length > 0),
      netProfit: pctChange(curProfit, prevProfit, expCovered && revCovered),
    },
    profitSeries,
    recentMonths,
    heatmap: { months: d.months, rows: rowsOut, breaks },
  };
}
