// The dashboard's display-only figures must agree with computeDashboard(), which stays the source of every headline
// number. Runs on the local build kit when it is present (the company data never leaves local disk).
import { beforeAll, expect, it } from 'vitest';
import { describeWithKit } from './kit-guard';
import { resetDb, setAsOf } from './db';
import { prisma } from '@/lib/db';
import { loadKit } from '@/lib/seed/kit';
import { seedAll } from '@/lib/seed/seed';
import { loadBudgets, loadState, loadSubscriptionsMonthly } from '@/lib/server/state';
import { computeDashboard, firstDataMonth, type Filters } from '@/lib/finance/dashboard';
import { computeDashboardExtras } from '@/lib/finance/dashboard-extras';
import { addMonths } from '@/lib/months';

const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(0.02);

describeWithKit('dashboard extras agree with computeDashboard', () => {
  let state: Awaited<ReturnType<typeof loadState>>;
  let variants: Filters[] = [];

  beforeAll(async () => {
    const kit = loadKit();
    await resetDb();
    await seedAll(prisma, kit);
    await setAsOf(kit.expected.as_of_date);
    state = await loadState();
    const current = state.settings.asOf.slice(0, 7);
    const first = firstDataMonth(state.rows)!;
    const deps = state.ref.departments;
    const cat = state.ref.categories[0]!.name;
    variants = [
      { start: first, end: current, department: 'All', category: 'All', status: 'All' },
      { start: addMonths(current, -5), end: current, department: 'All', category: 'All', status: 'All' },
      { start: first, end: addMonths(current, 3), department: deps[0]!, category: 'All', status: 'All' },
      { start: first, end: current, department: 'All', category: cat, status: 'All' },
      { start: first, end: current, department: deps[1]!, category: 'All', status: 'Not recorded' },
    ];
  });

  async function run(filters: Filters) {
    const d = computeDashboard({
      rows: state.rows,
      revenue: state.revenue,
      subscriptionsMonthly: await loadSubscriptionsMonthly(state.ref.departments),
      budgets: await loadBudgets(),
      departments: state.ref.departments,
      filters,
      settings: state.settings,
    });
    return { d, x: computeDashboardExtras({ rows: state.rows, revenue: state.revenue, filters, d }) };
  }

  it('net profit by month adds up to revenue, expenses and net profit', async () => {
    for (const f of variants) {
      const { d, x } = await run(f);
      expect(x.profitSeries.map((p) => p.month)).toEqual(d.months);
      near(x.profitSeries.reduce((a, p) => a + p.revenue, 0), d.revenue);
      near(x.profitSeries.reduce((a, p) => a + p.expenses, 0), d.expensesForProfit);
      near(x.profitSeries.reduce((a, p) => a + p.profit, 0), d.netProfit);
    }
  });

  it('the heatmap holds the same spend as the category breakdown', async () => {
    for (const f of variants) {
      const { d, x } = await run(f);
      const byCat = new Map(d.categories.map((c) => [c.name, c.amount]));
      const named = x.heatmap.rows.filter((r) => r.category !== 'All other');
      for (const r of named) {
        near(r.total, byCat.get(r.category) ?? 0);
        near(r.values.reduce((a, v) => a + v, 0), r.total);
      }
      near(
        x.heatmap.rows.reduce((a, r) => a + r.total, 0),
        d.categories.reduce((a, c) => a + c.amount, 0),
      );
    }
  });

  it('the current-month bars end with the current month figure', async () => {
    const { d, x } = await run(variants[0]!);
    expect(x.recentMonths).toHaveLength(6);
    expect(x.recentMonths.at(-1)!.month).toBe(d.current);
    near(x.recentMonths.at(-1)!.amount, d.currentMonth);
    near(x.recentMonths.at(-2)!.amount, d.previousMonth);
  });

  it('compares only with a previous window the data fully covers', async () => {
    // The default range starts at the first month with data, so there is nothing before it to compare with.
    const { x } = await run(variants[0]!);
    expect(x.change.total).toBeNull();
    expect(x.change.netProfit).toBeNull();
    // Six months ending at the as-of month have a fully loaded six months before them.
    const recent = await run(variants[1]!);
    expect(recent.x.change.total).not.toBeNull();
  });
});
