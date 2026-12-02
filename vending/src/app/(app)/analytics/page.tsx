import Link from 'next/link';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { bucketDays, byHour, byMachine, byWeekday, daily, exceptions, machineList, parseRange, products, summary, suspectCosts } from '@/lib/server/analytics';
import { sp, type SearchParams } from '@/lib/server/params';
import { STATUS_LABEL } from '@/lib/haha/types';
import { change, fmtInt, fmtPct, fmtUsd } from '@/lib/time';
import { Kpi } from '@/components/Kpi';
import { Card, SectionTitle } from '@/components/ui/Card';
import { Columns, Ranked, Share, Stacked } from '@/components/charts/Charts';
import { Delta, Empty, MachineSwatch, PageHead, RangeBar, td, th } from '@/components/vend';

export const metadata = { title: 'Analytics' };

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hourLabel = (h: number) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePageUser();
  const params = await searchParams;
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const range = await parseRange(params, tz, '30d');
  const all = await machineList(true);
  const machine = all.find((m) => m.id === sp(params, 'machine'))?.id;
  const [cur, prev, series, hours, weekdays, top, perMachine, prevPerMachine, exc, suspect] = await Promise.all([
    summary(range.fromAt, range.toAt, machine),
    summary(range.prevFromAt, range.prevToAt, machine),
    daily(range, tz, machine),
    byHour(range.fromAt, range.toAt, tz, machine),
    byWeekday(range.fromAt, range.toAt, tz, machine),
    products(range.fromAt, range.toAt, machine, 15),
    byMachine(range.fromAt, range.toAt),
    byMachine(range.prevFromAt, range.prevToAt),
    exceptions(range.fromAt, range.toAt, machine),
    suspectCosts(),
  ]);

  const shownMachines = all.filter((m) => (machine ? m.id === machine : !m.removed || perMachine.has(m.id)));
  const b = bucketDays(series.days);
  const buckets = [...new Set(series.days.map(b.key))];
  const val = (mId: string, k: string) => series.rows.filter((r) => r.machineId === mId && b.key(r.day) === k).reduce((a, r) => a + r.revenue, 0);
  const totalRevenue = [...perMachine.values()].reduce((a, r) => a + r.revenue, 0);
  const profit = cur.costedNet - cur.cost;
  const keep = { machine };

  return (
    <div>
      <PageHead
        title="Analytics"
        sub={`${range.label} · ${range.from} to ${range.to} (${range.days} day${range.days === 1 ? '' : 's'}), compared with the ${range.days} days before`}
        actions={
          <form method="get" action="/analytics" className="flex items-center gap-1.5">
            {range.key === 'custom' ? (
              <>
                <input type="hidden" name="from" value={range.from} />
                <input type="hidden" name="to" value={range.to} />
              </>
            ) : (
              <input type="hidden" name="range" value={range.key} />
            )}
            <label htmlFor="a-machine" className="sr-only">
              Machine
            </label>
            <select id="a-machine" name="machine" defaultValue={machine ?? ''} className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[13px]">
              <option value="">All machines</option>
              {all.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-lg border border-line bg-paper px-3 py-1.5 text-[13px] font-semibold text-ink hover:border-line-strong">
              Show
            </button>
          </form>
        }
      />
      <RangeBar range={range} path="/analytics" keep={keep} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Revenue" icon="coins" value={fmtUsd(cur.revenue, false)} sub={<Delta value={change(cur.revenue, prev.revenue)} />} />
        <Kpi label="Orders" icon="receipt" accent="blue" value={fmtInt(cur.orders)} sub={<Delta value={change(cur.orders, prev.orders)} />} />
        <Kpi label="Average order" icon="card" accent="green" value={fmtUsd(cur.avgOrder)} sub={<Delta value={change(cur.avgOrder, prev.avgOrder)} />} />
        <Kpi label="Items sold" icon="bars" accent="orange" value={fmtInt(cur.units)} sub={`${(cur.orders ? cur.units / cur.orders : 0).toFixed(1)} per order`} />
        <Kpi label="Per day" icon="calendar" accent="sky" value={fmtUsd(cur.revenue / range.days)} sub={`${(cur.orders / range.days).toFixed(1)} orders a day`} />
        <Kpi label="Net of sales tax" icon="wallet" accent="gray" value={fmtUsd(cur.net, false)} sub={`${fmtUsd(cur.tax)} tax collected`} />
        <Kpi label="Gross margin" icon="percent" accent="purple" value={fmtPct(cur.margin)} sub={cur.margin === null ? 'Add product costs in Haha' : `${fmtUsd(profit, false)} gross profit`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Card title={`Revenue by ${b.unit}${machine ? '' : ' and machine'}`} note="Paid orders including tax, minus refunds. Days are in the machines' local time.">
          {cur.orders ? (
            <Stacked
              labels={buckets.map(b.label)}
              kind="money"
              label={`Revenue by ${b.unit}, ${range.label}`}
              series={shownMachines.map((m) => ({ name: m.name, color: m.color, values: buckets.map((k) => val(m.id, k)) }))}
            />
          ) : (
            <Empty>No paid orders in this period.</Empty>
          )}
        </Card>
        <Card title={machine ? 'Share of all machines' : 'Share by machine'}>
          {totalRevenue ? (
            <Share
              label={`Revenue share by machine, ${range.label}`}
              slices={all.filter((m) => perMachine.get(m.id)?.revenue).map((m) => ({ name: m.name, value: perMachine.get(m.id)!.revenue, color: m.color }))}
            />
          ) : (
            <Empty>No revenue in this period.</Empty>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Orders by hour of day" note="Plan restock visits for the quiet hours and keep best sellers full before the peaks.">
          <Columns labels={hours.map((h) => hourLabel(h.hour))} values={hours.map((h) => h.orders)} extra={hours.map((h) => fmtUsd(h.revenue))} kind="count" label="Orders by hour of day" />
        </Card>
        <Card title="Orders by day of week">
          <Columns labels={WEEKDAYS} values={weekdays.map((d) => d.orders)} extra={weekdays.map((d) => fmtUsd(d.revenue))} kind="count" color="#2563EB" label="Orders by day of week" />
        </Card>
      </div>

      <SectionTitle sub={<Link href={`/products?${new URLSearchParams(range.key === 'custom' ? { from: range.from, to: range.to } : { range: range.key })}`} className="text-amber-strong hover:underline">Every product →</Link>}>Top products</SectionTitle>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="By revenue">{top.length ? <Ranked labels={top.map((p) => p.name)} values={top.map((p) => p.revenue)} kind="money" label="Top 15 products by revenue" /> : <Empty>No sales.</Empty>}</Card>
        <Card title="By units">
          {top.length ? (
            (() => {
              const byUnits = [...top].sort((a, b) => b.units - a.units);
              return <Ranked labels={byUnits.map((p) => p.name)} values={byUnits.map((p) => p.units)} kind="count" color="#0AA17A" label="Top products by units sold" />;
            })()
          ) : (
            <Empty>No sales.</Empty>
          )}
        </Card>
      </div>

      {!machine && (
        <>
          <SectionTitle>Machines compared</SectionTitle>
          <div className="overflow-x-auto rounded-xl border border-line bg-paper">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead className="bg-kraft">
                <tr>
                  <th className={th}>Machine</th>
                  <th className={`${th} text-right!`}>Revenue</th>
                  <th className={`${th} text-right!`}>Change</th>
                  <th className={`${th} text-right!`}>Orders</th>
                  <th className={`${th} text-right!`}>Avg order</th>
                  <th className={`${th} text-right!`}>Items</th>
                  <th className={`${th} text-right!`}>Per day</th>
                  <th className={`${th} text-right!`}>Share</th>
                </tr>
              </thead>
              <tbody>
                {shownMachines.map((m) => {
                  const r = perMachine.get(m.id) ?? { revenue: 0, orders: 0, units: 0 };
                  const p = prevPerMachine.get(m.id);
                  return (
                    <tr key={m.id} className="border-t border-line-soft">
                      <td className={td}>
                        <Link href={`/analytics?${new URLSearchParams({ ...(range.key === 'custom' ? { from: range.from, to: range.to } : { range: range.key }), machine: m.id })}`} className="flex items-center gap-2 text-ink hover:underline">
                          <MachineSwatch color={m.color} />
                          {m.name}
                        </Link>
                      </td>
                      <td className={`${td} tabular text-right font-semibold text-ink`}>{fmtUsd(r.revenue)}</td>
                      <td className={`${td} tabular text-right text-[12px]`}>
                        <Delta value={change(r.revenue, p?.revenue ?? 0)} suffix="" fallback="—" />
                      </td>
                      <td className={`${td} tabular text-right`}>{fmtInt(r.orders)}</td>
                      <td className={`${td} tabular text-right`}>{r.orders ? fmtUsd(r.revenue / r.orders) : '—'}</td>
                      <td className={`${td} tabular text-right`}>{fmtInt(r.units)}</td>
                      <td className={`${td} tabular text-right`}>{fmtUsd(r.revenue / range.days)}</td>
                      <td className={`${td} tabular text-right text-muted`}>{totalRevenue ? fmtPct(r.revenue / totalRevenue) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {exc.length > 0 && (
        <>
          <SectionTitle sub="Door opened but no money collected">Orders without a sale</SectionTitle>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {exc.map((e) => (
              <Kpi
                key={e.status}
                label={STATUS_LABEL[e.status] || e.status}
                icon="flag"
                accent={e.status === 'NOT_CONSUMED' ? 'gray' : 'red'}
                value={fmtInt(e.orders)}
                sub={e.amount ? `${fmtUsd(e.amount)} not collected` : 'Nothing taken'}
                href={`/orders?${new URLSearchParams({ ...(range.key === 'custom' ? { from: range.from, to: range.to } : { range: range.key }), status: 'problems', ...(machine ? { machine } : {}) })}`}
              />
            ))}
          </div>
        </>
      )}
      <p className="mt-6 text-[12px] text-muted">
        Margin uses each product&apos;s current cost in Haha, so it&apos;s an estimate for older sales and leaves out products without a usable cost ({fmtPct(cur.net ? cur.costedNet / cur.net : null)} of net sales have one).
        {suspect.length > 0 && (
          <>
            {' '}
            {suspect.length} product{suspect.length === 1 ? ' has a cost' : 's have costs'} above the selling price in Haha and {suspect.length === 1 ? 'is' : 'are'} left out:{' '}
            {suspect.map((p) => `${p.name} (${fmtUsd(p.price)} price, ${fmtUsd(p.cost)} cost)`).join(', ')}. Fix {suspect.length === 1 ? 'it' : 'them'} in the Haha app.
          </>
        )}
      </p>
    </div>
  );
}
