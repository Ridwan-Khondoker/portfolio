// Vending › Today (vending/overview.blade.php). Without sales (everyone but admins): machines, stock and alerts only.
import Link from 'next/link';
import type { OverviewData } from '@/lib/server/views';
import { PAID_STATUSES, ago, at, change, int, plural, severityClass, usd } from './format';
import { Bars, Online, Thumb, Tile } from './parts';
import { go, type VState } from './state';

export function Overview({ data, s, seesSales, tz }: { data: OverviewData; s: VState; seesSales: boolean; tz: string }) {
  const machines = data.machines;
  const onlineCount = machines.filter((m) => m.isOnline).length;
  const lowOrEmpty = machines.reduce((a, m) => a + m.stock.out + m.stock.low, 0);
  const tiles: [string, string, string][] = !seesSales
    ? [
        ['Machines online', `${onlineCount} of ${machines.length}`, machines.length - onlineCount > 0 ? `${machines.length - onlineCount} offline` : 'all online'],
        ['Low or empty', int(lowOrEmpty), `${plural(lowOrEmpty, 'product')} to restock`],
        ['Open alerts', int(data.alerts.length), 'across your machines'],
      ]
    : [
        ['Sales today', usd(data.today.revenue), `${change(data.today.revenue, data.yesterdaySoFar.revenue) ?? 'no sales'} vs. yesterday by now`],
        ['Orders today', int(data.today.orders), `${int(data.today.units)} items · avg ${usd(data.today.avgOrder)}`],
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

      {seesSales && (
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>Sales, last 14 days</strong>
          </div>
          <Bars id="vd-trend" title="Sales per day, last 14 days" points={data.trend.map((p) => ({ label: at(`${p.day}T12:00:00Z`, 'UTC', 'day'), value: p.revenue }))} format={usd} />
        </div>
      )}

      <div className="hb-card pb-scroll" style={{ marginBottom: '1rem' }}>
        <table className="hb-table pb-table">
          <caption className="pb-caption">Machines today</caption>
          <thead>
            <tr>
              <th scope="col">Machine</th>
              <th scope="col">Status</th>
              {seesSales && (
                <>
                  <th scope="col" className="hb-num">
                    Sales today
                  </th>
                  <th scope="col" className="hb-num">
                    Orders
                  </th>
                  <th scope="col">Last sale</th>
                </>
              )}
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
                {seesSales && (
                  <>
                    <td className="hb-num hb-strong">{usd(m.todayRevenue)}</td>
                    <td className="hb-num">{int(m.todayOrders)}</td>
                    <td>{ago(m.lastSaleAt)}</td>
                  </>
                )}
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

      <div className={seesSales ? 'vd-two' : undefined}>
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
        {seesSales && (
          <div className="hb-card vd-section">
            <div className="vd-head">
              <strong>Best sellers, last 7 days</strong>
            </div>
            <table className="hb-table pb-table">
              <caption className="pb-caption">Best sellers, last 7 days</caption>
              <tbody>
                {data.topProducts.length ? (
                  data.topProducts.map((p) => (
                    <tr key={p.name}>
                      <th scope="row">
                        <Thumb image={p.image} />
                        {p.name}
                      </th>
                      <td className="hb-num">{int(p.units)} sold</td>
                      <td className="hb-num hb-strong">{usd(p.revenue)}</td>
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
        )}
      </div>

      {seesSales && (
        <div className="hb-card pb-scroll">
          <table className="hb-table pb-table">
            <caption className="pb-caption">Latest orders</caption>
            <thead>
              <tr>
                <th scope="col">Latest orders</th>
                <th scope="col">Machine</th>
                <th scope="col">Items</th>
                <th scope="col">Status</th>
                <th scope="col" className="hb-num">
                  Total
                </th>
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
                    <td className="hb-num">{usd(o.total)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="hb-empty">
                    No orders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
