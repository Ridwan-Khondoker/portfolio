// Vending › Today (vending/overview.blade.php). Money (revenue, totals, prices) is for admins; everyone else, the public
// view included, sees the same page in orders and items. Under the tiles, the 3D cooler of one machine (the chips pick
// it; the choice is shared with the Stock tab through ?stockMachine).
import Link from 'next/link';
import type { OverviewData } from '@/lib/server/views';
import { PAID_STATUSES, ago, at, change, int, plural, severityClass, usd } from './format';
import { Cooler, type CoolerItem, type CoolerSlot } from './Cooler';
import { Bars, Online, Thumb, Tile } from './parts';
import { go, href, type VState } from './state';

export function Overview({ data, s, money, tz }: { data: OverviewData; s: VState; money: boolean; tz: string }) {
  const machines = data.machines;
  const onlineCount = machines.filter((m) => m.isOnline).length;
  const lowOrEmpty = machines.reduce((a, m) => a + m.stock.out + m.stock.low, 0);
  const t = data.today;
  const cooler = data.cooler;
  const sel = machines.find((m) => m.id === cooler?.machineId) ?? null;
  const tiles: [string, string, string][] = !money
    ? [
        ['Orders today', int(t.orders), `${change(t.orders, data.yesterdaySoFar.orders) ?? 'no orders'} vs. yesterday by now`],
        ['Items sold today', int(t.units), t.orders ? `${(t.units / t.orders).toFixed(1)} per order` : 'nothing yet today'],
        ['This month', `${int(data.month.orders)} orders`, `${change(data.month.orders, data.prevMonthSoFar.orders) ?? 'nothing'} vs. last month by now`],
        ['Machines online', `${onlineCount} of ${machines.length}`, `${lowOrEmpty} products low or empty`],
      ]
    : [
        ['Sales today', usd(t.revenue), `${change(t.revenue, data.yesterdaySoFar.revenue) ?? 'no sales'} vs. yesterday by now`],
        ['Orders today', int(t.orders), `${int(t.units)} items · avg ${usd(t.avgOrder)}`],
        ['This month', usd(data.month.revenue), `${change(data.month.revenue, data.prevMonthSoFar.revenue) ?? 'nothing'} vs. last month by now`],
        ['Machines online', `${onlineCount} of ${machines.length}`, `${lowOrEmpty} products low or empty`],
      ];

  return (
    <>
      <div className="vd-tiles">
        {tiles.map(([label, value, hint]) => (
          <Tile key={label} label={label} value={value} hint={hint} />
        ))}
      </div>

      {cooler && sel && (
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>In the machines now</strong>
          </div>
          <div className="vs-chips" role="tablist" aria-label="Machine to show">
            {machines.map((x) => (
              <Link
                key={x.id}
                role="tab"
                scroll={false}
                href={href(s, { stockMachine: x.id })}
                aria-selected={sel.id === x.id}
                className={`vs-chip${sel.id === x.id ? ' vs-chip--on' : ''}`}
              >
                <span className={`vs-dot${x.isOnline ? '' : ' vs-dot--off'}`} aria-hidden="true" />
                <span className="vs-chip__name">{x.name}</span>
                <span className="vs-chip__meta">
                  {x.stock.ok}/{x.stock.products} OK
                </span>
              </Link>
            ))}
          </div>
          <Cooler key={sel.id} machine={sel} items={JSON.parse(JSON.stringify(cooler.items)) as CoolerItem[]} slots={cooler.slots as CoolerSlot[]} tz={tz}>
            <div>
              <strong style={{ fontSize: '1.1rem' }}>{sel.name}</strong> <Online on={sel.isOnline} />
              <div className="pb-sub" style={{ fontSize: '.85rem', marginTop: '.25rem' }}>
                {money && `${usd(sel.todayRevenue)} · `}
                {int(sel.todayOrders)} {plural(sel.todayOrders, 'order')} today · last sale {ago(sel.lastSaleAt)}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem', marginTop: '.6rem' }}>
                <Link className="hb-btn hb-btn--ghost vs-small" href={go.machine(s, sel.id)}>
                  Machine page ›
                </Link>
                <Link className="hb-btn hb-btn--ghost vs-small" href={go.stock(s, sel.id)}>
                  Stock &amp; restocks ›
                </Link>
              </div>
            </div>
          </Cooler>
        </div>
      )}

      <div className="hb-card vd-section">
        <div className="vd-head">
          <strong>{money ? 'Sales' : 'Orders'}, last 14 days</strong>
        </div>
        {money ? (
          <Bars id="vd-trend" title="Sales per day, last 14 days" points={data.trend.map((p) => ({ label: at(`${p.day}T12:00:00Z`, 'UTC', 'day'), value: p.revenue }))} format={usd} />
        ) : (
          <Bars id="vd-trend" title="Orders per day, last 14 days" points={data.trend.map((p) => ({ label: at(`${p.day}T12:00:00Z`, 'UTC', 'day'), value: p.orders }))} format={(v) => `${int(v)} orders`} />
        )}
      </div>

      <div className="hb-card pb-scroll" style={{ marginBottom: '1rem' }}>
        <table className="hb-table pb-table">
          <caption className="pb-caption">Machines today</caption>
          <thead>
            <tr>
              <th scope="col">Machine</th>
              <th scope="col">Status</th>
              {money && (
                <th scope="col" className="hb-num">
                  Sales today
                </th>
              )}
              <th scope="col" className="hb-num">
                Orders
              </th>
              <th scope="col">Last sale</th>
              <th scope="col">Stock</th>
            </tr>
          </thead>
          <tbody>
            {machines.map((m) => (
              <tr key={m.id}>
                <th scope="row">
                  <Link className="vd-link" href={go.machine(s, m.id)}>
                    {m.name}
                  </Link>
                  <div className="pb-sub" style={{ fontWeight: 400, fontSize: '.8rem' }}>
                    {m.location ?? m.id}
                  </div>
                </th>
                <td>
                  <Online on={m.isOnline} />
                </td>
                {money && <td className="hb-num hb-strong">{usd(m.todayRevenue)}</td>}
                <td className="hb-num">{int(m.todayOrders)}</td>
                <td>{ago(m.lastSaleAt)}</td>
                <td>
                  {m.stock.out + m.stock.low > 0 ? (
                    <span className="hb-badge hb-badge--warn">
                      {m.stock.out} empty · {m.stock.low} low
                    </span>
                  ) : (
                    <span className="hb-badge hb-badge--good">OK</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="vd-two">
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>Open alerts</strong>
            <Link className="vd-link" href={go.tab(s, 'alerts')}>
              All alerts ›
            </Link>
          </div>
          {data.alerts.length ? (
            data.alerts.map((a) => (
              <div key={a.id} style={{ padding: '.35rem 0', borderTop: '1px solid var(--hb-line)' }}>
                <span className={`hb-badge ${severityClass(a.severity)}`}>{a.typeLabel}</span> {a.title}{' '}
                <span className="pb-sub" style={{ fontSize: '.8rem' }}>
                  · {ago(a.openedAt)}
                </span>
              </div>
            ))
          ) : (
            <div className="hb-empty">Nothing needs attention.</div>
          )}
        </div>
        <div className="hb-card vd-section">
            <div className="vd-head">
              <strong>Best sellers, last 7 days</strong>
            </div>
            <table className="hb-table pb-table">
              <caption className="pb-caption">Best sellers, last 7 days</caption>
              <tbody>
                {data.topProducts.length ? (
                  // Without money, rank by units (a revenue order would still give revenue away).
                  (money ? data.topProducts : [...data.topProducts].sort((a, b) => b.units - a.units)).map((p) => (
                    <tr key={p.name}>
                      <th scope="row">
                        <Thumb image={p.image} />
                        {p.name}
                      </th>
                      <td className="hb-num">{int(p.units)} sold</td>
                      {money && <td className="hb-num hb-strong">{usd(p.revenue)}</td>}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="hb-empty">No sales in the last 7 days.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
      </div>

        <div className="hb-card pb-scroll">
          <table className="hb-table pb-table">
            <caption className="pb-caption">Latest orders</caption>
            <thead>
              <tr>
                <th scope="col">Latest orders</th>
                <th scope="col">Machine</th>
                <th scope="col">Items</th>
                <th scope="col">Status</th>
                {money && (
                  <th scope="col" className="hb-num">
                    Total
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.recent.length ? (
                data.recent.map((o) => (
                  <tr key={o.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{at(o.saleAt, tz)}</td>
                    <td>{o.machineName}</td>
                    <td className="pb-sub">{o.items || '—'}</td>
                    <td>
                      <span className={`hb-badge ${PAID_STATUSES.includes(o.status) ? 'hb-badge--good' : 'hb-badge--mute'}`}>{o.statusLabel}</span>
                    </td>
                    {money && <td className="hb-num">{usd(o.total)}</td>}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={money ? 5 : 4} className="hb-empty">
                    No orders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
    </>
  );
}
