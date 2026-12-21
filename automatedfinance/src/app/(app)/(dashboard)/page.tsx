import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { hasRole } from '@/lib/security/roles';
import { cachedRecurring, cachedState, loadBudgets } from '@/lib/server/state';
import { parseFilters, filterQuery, type SearchParams } from '@/lib/server/filters';
import { loadAttention, type AttentionItem } from '@/lib/server/attention';
import { loadPageMeta } from '@/lib/server/meta';
import { resolveOrder } from '@/lib/dashboard/widgets';
import { loadDashboardOrder } from '@/lib/server/dashboard-layout';
import { computeDashboard, firstDataMonth, fyStartFor } from '@/lib/finance/dashboard';
import { computeDashboardExtras } from '@/lib/finance/dashboard-extras';
import { domainRows } from '@/lib/finance/recurring';
import { totalsRows } from '@/lib/finance/derive';
import { ZERO } from '@/lib/money';
import { fmtPct, fmtUsd } from '@/lib/format';
import { daysBetween, monthLabel } from '@/lib/months';
import { categoryColorMap, departmentColor, FOLD, SERIES } from '@/lib/palette';
import { Alert } from '@/components/ui/Field';
import { StatusChips } from '@/components/shell/StatusChips';
import { CategoryDonut, ClusteredChart, HBarChart, PeriodBars, StackedChart, TrendChart } from '@/components/charts/Charts';
import { Bento, type WidgetNode } from '@/components/dashboard/Bento';
import { DashboardFilters } from '@/components/dashboard/DashboardFilters';
import { DashboardState } from '@/components/dashboard/DashboardState';
import { Greeting } from '@/components/dashboard/Greeting';
import { Gauge } from '@/components/dashboard/Gauge';
import { Heatmap } from '@/components/dashboard/Heatmap';
import { KpiTile } from '@/components/dashboard/KpiTile';
import { NeedsYou } from '@/components/dashboard/NeedsYou';
import { Activity, DueSoon, EmptyLine, StatList, WidgetError, type ActivityItem, type DueItem } from '@/components/dashboard/Lists';
import { CustomizeControls } from '@/components/dashboard/Customize';

export const metadata = { title: 'Dashboard' };

/** A failing secondary widget shows its own error state instead of taking the dashboard down. */
async function safe<T>(what: string, p: Promise<T>): Promise<T | { error: string }> {
  try {
    return await p;
  } catch (err) {
    console.error(`[dashboard] ${what}:`, err instanceof Error ? err.message : err);
    return { error: what };
  }
}
const failed = (v: unknown): v is { error: string } => !!v && typeof v === 'object' && 'error' in v && !Array.isArray(v);

function ago(d: Date): string {
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86_400) return `${Math.round(s / 86_400)} d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
}

async function loadActivity(): Promise<ActivityItem[]> {
  const batches = await prisma.importBatch.findMany({
    where: { status: { in: ['COMMITTED', 'ROLLED_BACK', 'PREVIEW', 'HELD'] } },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: { id: true, status: true, origin: true, label: true, createdAt: true, createdById: true, committedAt: true, committedById: true, rolledBackAt: true, rolledBackById: true },
  });
  const ids = [...new Set(batches.flatMap((b) => [b.createdById, b.committedById, b.rolledBackById]).filter((v): v is string => !!v))];
  const users = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]));
  const origin = { UPLOAD: 'an upload', GOOGLE_SYNC: 'a Google sync', MANUAL: 'a manual entry', SEED: 'the first-time setup' } as const;
  return batches
    .map((b) => {
      const at = b.rolledBackAt ?? b.committedAt ?? b.createdAt;
      const actorId = b.rolledBackById ?? b.committedById ?? b.createdById;
      const u = actorId ? users.get(actorId) : undefined;
      const who = u ? u.name || u.email.split('@')[0]! : b.origin === 'GOOGLE_SYNC' ? 'Google sync' : 'System';
      const initials = who
        .split(/[\s@.]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join('');
      const text =
        b.status === 'ROLLED_BACK'
          ? `Rolled back ${origin[b.origin]}: ${b.label}`
          : b.status === 'COMMITTED'
            ? `Committed ${origin[b.origin]}: ${b.label}`
            : b.status === 'HELD'
              ? `Sync held for review: ${b.label}`
              : `Started an import (waiting for review): ${b.label}`;
      return { id: b.id, who, initials, text, when: ago(at), whenIso: at.toISOString(), at: at.getTime(), href: `/upload/${b.id}` };
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 6)
    .map(({ at: _at, ...rest }) => rest);
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePageUser();
  const params = await searchParams;
  const state = await cachedState();
  const { ref, settings, rows, app } = state;
  const current = settings.asOf.slice(0, 7);
  const firstMonth = firstDataMonth(rows);
  const categories = ref.categories.map((c) => c.name);
  const filters = parseFilters(params, { current, firstMonth, departments: ref.departments, categories });
  const editor = hasRole(user.role, 'EDITOR');

  const [recurring, budgets, meta, attention, activity, layout] = await Promise.all([
    cachedRecurring(ref.departments),
    loadBudgets(),
    loadPageMeta(),
    safe('Needs you', loadAttention(user.role)),
    editor ? safe('Recent activity', loadActivity()) : Promise.resolve([] as ActivityItem[]),
    // A missing or unreadable saved layout falls back to the default arrangement.
    loadDashboardOrder(user.userId, user.role).catch((err) => {
      console.error('[dashboard] layout:', err instanceof Error ? err.message : err);
      return { order: resolveOrder(null, user.role), saved: false };
    }),
  ]);
  const d = computeDashboard({ rows, revenue: state.revenue, subscriptionsMonthly: recurring.totalMonthlyDec ?? ZERO, budgets, departments: ref.departments, filters, settings });

  const needs: AttentionItem[] = failed(attention) ? [] : attention;

  function summary(): string {
    const month = monthLabel(d.current, true);
    const first =
      d.mom === null
        ? `${month} so far: ${fmtUsd(d.currentMonth)} in expenses, with nothing recorded for ${monthLabel(d.previous, true)}.`
        : `${month} so far: ${fmtUsd(d.currentMonth)} in expenses, ${fmtPct(Math.abs(d.mom))} ${d.mom >= 0 ? 'more' : 'less'} than ${monthLabel(d.previous, true)}.`;
    const scope = filters.department === 'All' ? '' : ` for ${filters.department}`;
    const second = `From ${monthLabel(d.months[0]!, true)} to ${monthLabel(d.months[d.months.length - 1]!, true)}${scope}, revenue is ${fmtUsd(d.revenue)} and net profit ${fmtUsd(d.netProfit)}${
      d.margin === null ? '' : ` (a ${fmtPct(d.margin)} margin)`
    }.`;
    const n = needs.length;
    const third = failed(attention) ? '' : n ? ` ${n} ${n === 1 ? 'item needs' : 'items need'} a look.` : ' Nothing needs your attention right now.';
    return `${first} ${second}${third}`;
  }

  const header = (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-[760px]">
        <Greeting firstName={user.name?.trim().split(/\s+/)[0] ?? null} serverHour={Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/New_York' })) % 24} />
        {rows.length > 0 && <p className="mt-1.5 text-[14px] leading-relaxed text-body">{summary()}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <StatusChips {...meta.chips} />
      </div>
    </div>
  );

  if (!rows.length) {
    return (
      <div>
        {header}
        <div className="surface p-6">
          <h2 className="text-[16px] font-semibold">No data yet</h2>
          <p className="mt-1 text-[13.5px] text-body">An Editor can import the expense workbook on the Upload &amp; sync page; every widget fills in from it.</p>
        </div>
      </div>
    );
  }

  const x = computeDashboardExtras({ rows, revenue: state.revenue, filters, d });
  const q = filterQuery(filters);
  const labels = d.series.map((s) => monthLabel(s.month));
  const nowIndex = d.months.indexOf(d.current);
  const firstProjected = d.series.findIndex((s) => s.revenueProjected);
  const pctOf = (v: number) => (d.total ? `${Math.round((v / d.total) * 100)}% of total` : '');
  const vsPrev = `vs the previous ${x.previous.months} ${x.previous.months === 1 ? 'month' : 'months'}`;


  // Colour follows the category: the seven largest categories over all data keep fixed slots.
  const allCats = new Map<string, number>();
  for (const r of totalsRows(rows)) allCats.set(r.category, (allCats.get(r.category) ?? 0) + r.amountUsd!.toNumber());
  const catColors = categoryColorMap([...allCats.entries()].map(([name, amount]) => ({ name, amount })));
  const slices = [...catColors.keys()].map((name) => ({ name, amount: d.categories.find((c) => c.name === name)?.amount ?? 0, color: catColors.get(name)! })).filter((s) => s.amount > 0);
  const other = d.categories.filter((c) => !catColors.has(c.name)).reduce((a, c) => a + c.amount, 0);
  if (other > 0) slices.push({ name: 'All other', amount: Math.round(other * 100) / 100, color: FOLD });

  const deptSeries = ref.departments
    .map((dep) => ({ name: dep, color: departmentColor(dep, ref.departments), values: d.series.map((s) => s.byDepartment[dep] ?? 0) }))
    .filter((s) => s.values.some((v) => v !== 0));

  // Due soon: domain renewals inside the alert window and pending payments with a due date.
  const window = Number(app.domainAlertDays) || 60;
  const due: DueItem[] = [
    ...domainRows(recurring.domains, settings.asOf, window)
      .filter((dm) => !dm.cancelled && dm.days !== null && dm.days <= window)
      .map((dm) => ({ id: `domain:${dm.domain}`, title: dm.domain, detail: `Domain renewal${dm.price ? ` · ${dm.price}` : ''}`, days: dm.days!, href: '/recurring' })),
    ...totalsRows(rows)
      .filter((r) => r.status === 'Pending' && r.dueDate && daysBetween(settings.asOf, r.dueDate) <= window)
      .map((r) => ({ id: `pay:${r.key}`, title: r.vendor || r.description || r.category, detail: `${fmtUsd(r.amountUsd?.toNumber() ?? 0)} · ${r.department ?? 'Shared / Unassigned'}`, days: daysBetween(settings.asOf, r.dueDate!), href: '/transactions?status=Pending' })),
  ]
    .sort((a, b) => a.days - b.days)
    .slice(0, 6);

  const marginSentence =
    d.margin === null
      ? 'There is no revenue in this range, so there is no margin to show.'
      : d.margin >= 0
        ? `Of every $1 of revenue in this range, ${Math.round(d.margin * 100)}¢ was left after expenses.`
        : `Expenses were higher than revenue in this range: a loss of ${Math.round(-d.margin * 100)}¢ on every $1.`;

  const widgets: WidgetNode[] = [
    {
      id: 'kpi-total',
      hero: true,
      body: (
        <KpiTile
          hero
          label="Total expenses"
          value={d.total}
          sub="Selected range"
          trend={{ change: x.change.total, goodWhenUp: false, vs: vsPrev }}
          spark={{ kind: 'line', values: d.series.map((s) => s.expenses), label: 'Monthly expenses across the range' }}
          href={`/transactions${q}`}
          hrefLabel="View these transactions"
        />
      ),
    },
    {
      id: 'kpi-month',
      body: (
        <KpiTile
          label="Current month"
          value={d.currentMonth}
          sub={`${monthLabel(d.current, true)} (in progress)`}
          trend={{ change: d.mom, goodWhenUp: false, vs: `vs ${monthLabel(d.previous, true)}` }}
          spark={{ kind: 'bars', values: x.recentMonths.map((m) => m.amount), label: 'Expenses for the last six months' }}
        />
      ),
    },
    {
      id: 'kpi-revenue',
      body: (
        <KpiTile
          label="Revenue"
          value={d.revenue}
          sub={d.revenueProjected ? `Includes ${fmtUsd(d.revenueProjected)} projected (after ${monthLabel(d.current)})` : 'P&L revenue, selected range'}
          trend={{ change: x.change.revenue, goodWhenUp: true, vs: vsPrev }}
          spark={{ kind: 'line', values: d.series.map((s) => s.revenue), label: 'Monthly revenue across the range' }}
        />
      ),
    },
    {
      id: 'kpi-profit',
      body: (
        <KpiTile
          label="Net profit / (loss)"
          value={d.netProfit}
          sub="Revenue − expenses"
          trend={{ change: x.change.netProfit, goodWhenUp: true, vs: vsPrev }}
          spark={{ kind: 'line', values: x.profitSeries.map((p) => p.profit), label: 'Monthly net profit across the range' }}
        />
      ),
    },
    {
      id: 'trend',
      title: 'Monthly expenses vs revenue',
      aside: <span className="text-[12px] text-muted">{d.monthCount} months</span>,
      note: firstProjected >= 0 ? 'Dashed revenue = projected months (after the as-of month). The yellow line marks the as-of month.' : 'The yellow line marks the as-of month.',
      body: <TrendChart labels={labels} expenses={d.series.map((s) => s.expenses)} revenue={d.series.map((s) => s.revenue)} firstProjected={firstProjected < 0 ? 9999 : firstProjected} nowIndex={nowIndex} height={300} />,
    },
    {
      id: 'needs',
      title: 'Needs you',
      aside: needs.length ? <span className="tabular rounded-full bg-line-soft px-2 py-0.5 text-[11.5px] font-semibold text-ink">{needs.length}</span> : undefined,
      body: failed(attention) ? <WidgetError what="Needs you" /> : <NeedsYou items={needs} />,
    },
    {
      id: 'profit-bars',
      title: 'Net profit by month',
      note: 'Revenue minus expenses for each month (business filter only, like Net profit). The solid bar is the as-of month.',
      body: x.profitSeries.some((p) => p.revenue || p.expenses) ? (
        <PeriodBars
          labels={labels}
          values={x.profitSeries.map((p) => p.profit)}
          currentIndex={nowIndex}
          label={`Net profit by month, ${labels[0]} to ${labels[labels.length - 1]}`}
          valueLabel="Net profit"
          details={x.profitSeries.map((p) => [`Revenue: ${fmtUsd(p.revenue, { cents: true })}`, `Expenses: ${fmtUsd(p.expenses, { cents: true })}`])}
        />
      ) : (
        <EmptyLine>No revenue or expenses in this range.</EmptyLine>
      ),
    },
    { id: 'margin', title: 'Profit margin', body: <Gauge value={d.margin} sentence={marginSentence} /> },
    { id: 'due', title: 'Due soon', aside: <span className="text-[12px] text-muted">next {window} days</span>, body: <DueSoon items={due} /> },
    {
      id: 'figures-expenses',
      title: 'Expenses',
      aside: <span className="text-[12px] text-muted">Counted rows only (no double counting of estimate vs actual blocks)</span>,
      body: (
        <StatList
          cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
          items={[
            { label: 'Previous month', value: fmtUsd(d.previousMonth), sub: monthLabel(d.previous, true) },
            {
              label: 'Month over month',
              value: d.mom === null ? 'n/a' : `${d.mom > 0 ? '▲' : d.mom < 0 ? '▼' : ''} ${fmtPct(Math.abs(d.mom))}`,
              sub: d.mom === null ? 'No spend last month' : `${d.mom > 0 ? 'Up' : 'Down'} vs ${monthLabel(d.previous)}`,
            },
            { label: 'Year to date', value: fmtUsd(d.ytd), sub: `Fiscal year from ${monthLabel(d.fyStart, true)}` },
            { label: 'Average per month', value: fmtUsd(d.average), sub: `Range total ÷ ${d.monthCount}` },
            { label: 'Fixed', value: fmtUsd(d.byType.Fixed), sub: pctOf(d.byType.Fixed ?? 0) },
            { label: 'Variable', value: fmtUsd(d.byType.Variable), sub: pctOf(d.byType.Variable ?? 0) },
            { label: 'Recurring commitments', value: fmtUsd(d.recurringCommitments), sub: `${monthLabel(d.current)}, recurring lines, excl. non-operating` },
            { label: 'Subscriptions & services', value: fmtUsd(d.subscriptionsMonthly), sub: 'Monthly equivalent of the current list', href: '/recurring' },
            {
              label: 'Outstanding',
              value: fmtUsd(d.outstanding),
              sub: `${d.outstandingCount} pending/overdue (${d.overdueCount} overdue) · status not recorded on ${d.notRecordedCount.toLocaleString()} rows`,
              href: '/transactions?status=Overdue',
            },
            { label: 'Non-operating', value: fmtUsd(d.byType['Non-operating']), sub: `Partner distributions${d.byType.Unclassified ? ` · ${fmtUsd(d.byType.Unclassified)} unitemized P&L totals` : ''}` },
          ]}
        />
      ),
    },
    {
      id: 'figures-profit',
      title: 'Profitability',
      aside: <span className="text-[12px] text-muted">Category and status filters don’t apply</span>,
      body: (
        <StatList
          cols="grid-cols-1 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-1"
          items={[
            { label: 'Expenses', value: fmtUsd(d.expensesForProfit), sub: 'Business filter only' },
            { label: 'Operating cash flow', value: 'Not available', sub: 'No cash-timing data in the source sheets', tone: 'muted' },
            { label: 'Largest category', value: d.largestCategory?.name ?? '–', sub: d.largestCategory ? fmtUsd(d.largestCategory.amount) : '', tone: 'text' },
          ]}
        />
      ),
    },
    {
      id: 'categories',
      title: 'Expense breakdown by category',
      note: 'The seven largest categories overall keep fixed colours; the rest are grouped as All other.',
      body: slices.length ? <CategoryDonut slices={slices} /> : <EmptyLine>No expenses in this range.</EmptyLine>,
    },
    {
      id: 'types',
      title: 'Fixed vs variable',
      body: (
        <HBarChart
          label="Expenses by type"
          labels={['Fixed', 'Variable', 'Non-operating', 'Unclassified']}
          values={[d.byType.Fixed ?? 0, d.byType.Variable ?? 0, d.byType['Non-operating'] ?? 0, d.byType.Unclassified ?? 0]}
          height={200}
        />
      ),
    },
    {
      id: 'budget',
      title: `Actual vs budget · ${monthLabel(filters.end, true)}`,
      note: 'Budget = monthly run-rate per business (editable in Settings).',
      body: d.budget.length ? (
        <ClusteredChart
          label={`Actual vs budget for ${monthLabel(filters.end, true)}`}
          labels={d.budget.map((b) => (b.department.length > 8 ? b.department.split(' ') : b.department))}
          series={[
            { name: 'Actual', color: SERIES[0], values: d.budget.map((b) => b.actual) },
            { name: 'Budget', color: SERIES[1], values: d.budget.map((b) => b.budget) },
          ]}
        />
      ) : (
        <EmptyLine>No budget or spend for {monthLabel(filters.end, true)}. Budgets are set in Settings.</EmptyLine>
      ),
    },
    {
      id: 'business',
      title: 'Monthly expenses by business',
      body: deptSeries.length ? <StackedChart label="Monthly expenses stacked by business" labels={labels} series={deptSeries} /> : <EmptyLine>No expenses in this range.</EmptyLine>,
    },
    {
      id: 'vendors',
      title: 'Top 10 vendors / payees',
      note: 'Excludes P&L summary totals (they have no vendor detail).',
      body: d.vendors.length ? <HBarChart label="Top 10 vendors by spend" labels={d.vendors.map((v) => v.name)} values={d.vendors.map((v) => v.amount)} /> : <EmptyLine>No vendor spend in this range.</EmptyLine>,
    },
    {
      id: 'heatmap',
      title: 'Spend by category and month',
      note: 'Counted rows with the same filters as the breakdown above; the eight largest categories, the rest as All other.',
      body: <Heatmap months={x.heatmap.months} labels={labels} rows={x.heatmap.rows} breaks={x.heatmap.breaks} />,
    },
    {
      id: 'table',
      title: 'Monthly figures',
      body: (
        <details className="group">
          <summary className="cursor-pointer list-none text-[13px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 hover:bg-kraft">
              <span className="group-open:hidden">Show as a table</span>
              <span className="hidden group-open:inline">Hide the table</span>
            </span>
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="py-1.5 pr-3 font-medium">Month</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Expenses</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Revenue</th>
                  {deptSeries.map((s) => (
                    <th key={s.name} className="py-1.5 pr-3 text-right font-medium">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.series.map((s) => (
                  <tr key={s.month} className="border-b border-line-soft">
                    <td className="py-1 pr-3 text-ink">{monthLabel(s.month, true)}</td>
                    <td className="tabular py-1 pr-3 text-right">{fmtUsd(s.expenses, { cents: true })}</td>
                    <td className="tabular py-1 pr-3 text-right">
                      {fmtUsd(s.revenue, { cents: true })}
                      {s.revenueProjected ? ' *' : ''}
                    </td>
                    {deptSeries.map((dep) => (
                      <td key={dep.name} className="tabular py-1 pr-3 text-right">
                        {fmtUsd(s.byDepartment[dep.name] ?? 0, { cents: true })}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {firstProjected >= 0 && <p className="mt-2 text-xs text-muted">* projected revenue</p>}
          </div>
        </details>
      ),
      note: 'Every month in the range with expenses, revenue and each business: the table view of the charts.',
    },
    {
      id: 'activity',
      title: 'Recent activity',
      body: failed(activity) ? <WidgetError what="Recent activity" /> : <Activity items={activity} />,
    },
  ];

  return (
    <DashboardState initialOrder={layout.order} defaultOrder={resolveOrder(null, user.role)}>
      {params.denied && (
        <div className="mb-4">
          <Alert tone="warn">Your role does not have access to that page.</Alert>
        </div>
      )}
      {header}
      <div className="mb-5">
        <DashboardFilters
          {...filters}
          departments={ref.departments}
          categories={categories}
          firstMonth={firstMonth ?? filters.start}
          current={current}
          fyStart={fyStartFor(settings.asOf, settings.fyStartMonth)}
          exportHref={`/api/export/transactions${q}`}
          note={`${monthLabel(d.months[0]!)} – ${monthLabel(d.months[d.months.length - 1]!)} (${d.monthCount} months)${
            filters.end > current ? ' · the range runs past the as-of month, so estimate and projected figures are included' : ''
          }`}
        >
          <CustomizeControls />
        </DashboardFilters>
      </div>
      <Bento widgets={widgets} />
    </DashboardState>
  );
}
