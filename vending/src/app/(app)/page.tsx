import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { byMachine, daily, machineList, products, summary } from '@/lib/server/analytics';
import { health, machineStock } from '@/lib/server/stock';
import { STATUS_LABEL } from '@/lib/haha/types';
import { addDays, ago, change, fmtDay, fmtInt, fmtTime, fmtUsd, startOfDay, ymdIn } from '@/lib/time';
import { Kpi } from '@/components/Kpi';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Field';
import { Ranked, Stacked } from '@/components/charts/Charts';
import { Delta, Empty, OnlinePill, PageHead, SeverityBadge } from '@/components/vend';

export const metadata = { title: 'Dashboard' };

export default async function DashboardPage() {
  await requirePageUser();
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = new Date();
  const today = ymdIn(now, tz);
  const todayAt = startOfDay(today, tz);
  const yAt = startOfDay(addDays(today, -1), tz);
  const elapsed = now.getTime() - todayAt.getTime();
  const monthAt = startOfDay(`${today.slice(0, 7)}-01`, tz);
  const prevMonthFirst = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
  const prevMonthAt = startOfDay(prevMonthFirst, tz);
  const dayOfMonth = Number(today.slice(8, 10));
  const prevMonthSameDay = startOfDay(addDays(prevMonthFirst, dayOfMonth - 1), tz);
  const trend = { from: addDays(today, -13), to: today, fromAt: startOfDay(addDays(today, -13), tz), toAt: startOfDay(addDays(today, 1), tz) };

  const [machines, rawMachines, tSum, ySum, mSum, pmSum, todayBy, series, top, alerts, recent, stock, lastSales, syncCount] = await Promise.all([
    machineList(),
    prisma.machine.findMany({ where: { removed: false } }),
    summary(todayAt, now),
    summary(yAt, new Date(yAt.getTime() + elapsed)),
    summary(monthAt, now),
    summary(prevMonthAt, new Date(prevMonthSameDay.getTime() + elapsed)),
    byMachine(todayAt, now),
    daily(trend, tz),
    products(startOfDay(addDays(today, -6), tz), now, undefined, 8),
    prisma.alert.findMany({ where: { resolvedAt: null }, orderBy: [{ severity: 'asc' }, { openedAt: 'desc' }], take: 6 }),
    prisma.sale.findMany({ orderBy: { saleAt: 'desc' }, take: 8, include: { items: { select: { productName: true, quantity: true } } } }),
    machineStock(settings.rules.defaultPar, settings.coverDays),
    prisma.$queryRaw<{ machineId: string; last: Date }[]>`SELECT "machineId", MAX("saleAt") AS last FROM "Sale" WHERE "status" IN ('PAID','PARTIALLY_PAID','PUSH_SUCCESS') GROUP BY 1`,
    prisma.syncRun.count({ where: { ok: true } }),
  ]);

  if (!syncCount) {
    return (
      <div>
        <PageHead title="Dashboard" />
        <Alert tone="info">Waiting for the first sync with Haha. It starts about 30 seconds after the server boots and takes under a minute.</Alert>
      </div>
    );
  }

  const raw = new Map(rawMachines.map((m) => [m.id, m]));
  const last = new Map(lastSales.map((r) => [r.machineId, r.last]));
  const nameOf = new Map(machines.map((m) => [m.id, m.name]));
  const colorOf = new Map(machines.map((m) => [m.id, m.color]));
  const totals = series.days.map((d) => series.rows.filter((r) => r.day === d).reduce((a, r) => a + r.revenue, 0));

  return (
    <div>
      <PageHead
        title="Today"
        sub={
          <>
            {new Date().toLocaleDateString('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' })} · live from Haha, refreshed every 2 minutes
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Revenue today" icon="coins" accent="gold" value={fmtUsd(tSum.revenue)} sub={<Delta value={change(tSum.revenue, ySum.revenue)} suffix="vs yesterday so far" fallback={`Yesterday by now: ${fmtUsd(ySum.revenue)}`} />} />
        <Kpi label="Orders today" icon="receipt" accent="blue" value={fmtInt(tSum.orders)} sub={<Delta value={change(tSum.orders, ySum.orders)} suffix="vs yesterday so far" fallback={`Yesterday by now: ${ySum.orders}`} />} />
        <Kpi label="Average order" icon="card" accent="green" value={tSum.orders ? fmtUsd(tSum.avgOrder) : '—'} sub={`${fmtInt(tSum.units)} items sold today`} />
        <Kpi label="This month" icon="calendar" accent="purple" value={fmtUsd(mSum.revenue, false)} sub={<Delta value={change(mSum.revenue, pmSum.revenue)} suffix="vs last month to date" />} />
        <Kpi
          label="Machines online"
          icon="wave"
          accent={machines.every((m) => m.isOnline) ? 'green' : 'red'}
          value={`${machines.filter((m) => m.isOnline).length} of ${machines.length}`}
          sub={machines.every((m) => m.isOnline) ? 'All connected' : `Offline: ${machines.filter((m) => !m.isOnline).map((m) => m.name).join(', ')}`}
          href="/machines"
        />
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Machines</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {machines.map((m) => {
          const r = raw.get(m.id)!;
          const t = todayBy.get(m.id);
          const h = health(stock.get(m.id) ?? []);
          return (
            <Link key={m.id} href={`/machines/${encodeURIComponent(m.id)}`} className="group rounded-xl border border-line bg-paper p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[var(--shadow-card)]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold leading-snug text-ink">
                    <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: m.color }} />
                    {m.name}
                  </p>
                  <p className="truncate text-[12px] text-muted">{r.location || m.id}</p>
                </div>
                <OnlinePill online={m.isOnline} />
              </div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div>
                  <p className="tabular text-[20px] font-semibold text-ink">{fmtUsd(t?.revenue ?? 0)}</p>
                  <p className="text-[12px] text-muted">
                    {t?.orders ?? 0} order{t?.orders === 1 ? '' : 's'} today · last sale {ago(last.get(m.id))}
                  </p>
                </div>
              </div>
              <p className="mt-2 border-t border-line-soft pt-2 text-[12px] text-body">
                {h.out - h.negative > 0 || h.low > 0 ? (
                  <>
                    <strong className="font-semibold text-danger">{h.out - h.negative}</strong> empty · <strong className="font-semibold text-amber-strong">{h.low}</strong> low
                  </>
                ) : (
                  <span className="text-signal">Stock OK</span>
                )}
                {h.negative > 0 && <span className="text-muted"> · {h.negative} need recount</span>}
              </p>
            </Link>
          );
        })}
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Revenue, last 14 days" actions={<Link href="/analytics?range=30d" className="text-[13px] font-medium text-amber-strong hover:underline">Analytics →</Link>} note={`Total ${fmtUsd(totals.reduce((a, b) => a + b, 0))}. Paid orders, tax included, by local day.`}>
          <Stacked
            labels={series.days.map((d) => fmtDay(d))}
            kind="money"
            label="Daily revenue by machine, last 14 days"
            series={machines.map((m) => ({ name: m.name, color: m.color, values: series.days.map((d) => series.rows.find((r) => r.day === d && r.machineId === m.id)?.revenue ?? 0) }))}
          />
        </Card>
        <Card title="Open alerts" actions={<Link href="/alerts" className="text-[13px] font-medium text-amber-strong hover:underline">All alerts →</Link>}>
          {alerts.length ? (
            <ul className="divide-y divide-line-soft">
              {alerts.map((a) => (
                <li key={a.id} className="py-2.5">
                  <div className="flex items-start gap-2">
                    <SeverityBadge severity={a.severity} />
                    <div className="min-w-0">
                      <Link href={a.machineId ? `/machines/${encodeURIComponent(a.machineId)}` : '/alerts'} className="font-medium text-ink hover:underline">
                        {a.title}
                      </Link>
                      <p className="text-[12px] text-muted">Since {ago(a.openedAt)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing needs attention.</Empty>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Best sellers, last 7 days" actions={<Link href="/products?range=7d" className="text-[13px] font-medium text-amber-strong hover:underline">All products →</Link>}>
          {top.length ? <Ranked labels={top.map((p) => p.name)} values={top.map((p) => p.revenue)} kind="money" label="Top products by revenue, last 7 days" /> : <Empty>No sales in the last 7 days.</Empty>}
        </Card>
        <Card title="Latest orders" actions={<Link href="/orders" className="text-[13px] font-medium text-amber-strong hover:underline">All orders →</Link>}>
          <ul className="divide-y divide-line-soft">
            {recent.map((s) => (
              <li key={s.id}>
                <Link href={`/orders/${encodeURIComponent(s.id)}`} className="flex items-center gap-3 py-2 hover:bg-kraft">
                  <span aria-hidden className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: colorOf.get(s.machineId) ?? '#CBD5E1' }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-ink">{s.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.productName}`).join(', ') || STATUS_LABEL[s.status] || s.status}</p>
                    <p className="text-[12px] text-muted">
                      {nameOf.get(s.machineId) ?? s.machineId} · {fmtTime(s.saleAt, tz)}
                      {s.saleAt < todayAt ? `, ${fmtDay(ymdIn(s.saleAt, tz))}` : ''}
                    </p>
                  </div>
                  <span className={`tabular text-[13px] font-semibold ${['PAID', 'PARTIALLY_PAID', 'PUSH_SUCCESS'].includes(s.status) ? 'text-ink' : 'text-muted'}`}>
                    {['PAID', 'PARTIALLY_PAID', 'PUSH_SUCCESS'].includes(s.status) ? fmtUsd(Number(s.total)) : STATUS_LABEL[s.status] || s.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

