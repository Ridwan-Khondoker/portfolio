// Vending › Sales (vending/sales.blade.php and vending/orders.blade.php): analytics or the order list, over a range.
// Money columns are for admins; everyone else (the public view included) sees orders and items only.
import Link from 'next/link';
import type { OrdersData, SalesData } from '@/lib/server/views';
import { DateRange } from './DateRange';
import { PAID_STATUSES, at, change, hourLabel, int, pct, usd } from './format';
import { Bars, Thumb, Tile } from './parts';
import { RANGE_KEYS, RANGE_LABELS, go, href, type VState } from './state';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function Sales({ data, s, money, tz }: { data: SalesData | OrdersData; s: VState; money: boolean; tz: string }) {
  const isOrders = s.salesView === 'orders';
  const rangeKey = data.range.key;
  return (
    <>
      <div className="hb-bar" style={{ marginBottom: '1rem' }}>
        <div className="hb-seg" role="group" aria-label="Show">
          <Link href={href(s, { salesView: 'sales', ordersPage: 1 })} aria-pressed={!isOrders}>
            Analytics
          </Link>
          <Link href={href(s, { salesView: 'orders', ordersPage: 1 })} aria-pressed={isOrders}>
            Orders
          </Link>
        </div>
        <div className="hb-seg" role="group" aria-label="Range">
          {RANGE_KEYS.map((key) => (
            <Link key={key} href={go.range(s, key)} aria-pressed={rangeKey === key}>
              {RANGE_LABELS[key]}
            </Link>
          ))}
        </div>
        <DateRange key={`${data.range.from}-${data.range.to}`} from={data.range.from} to={data.range.to} base={href(s).replace(/^\/\??/, '')} />
      </div>

      {isOrders ? <Orders data={data as OrdersData} s={s} money={money} tz={tz} /> : <Analytics data={data as SalesData} s={s} money={money} />}
    </>
  );
}

function Analytics({ data, s, money }: { data: SalesData; s: VState; money: boolean }) {
  const sm = data.summary;
  const p = data.previous;
  return (
    <>
      <div className="vd-tiles">
        {money ? (
          <>
            <Tile label="Revenue" value={usd(sm.revenue)} hint={`${change(sm.revenue, p.revenue) ?? '—'} vs. the period before`} />
            <Tile label="Orders" value={int(sm.orders)} hint={`${change(sm.orders, p.orders) ?? '—'} vs. the period before`} />
            <Tile label="Average order" value={usd(sm.avgOrder)} hint={`${int(sm.units)} items sold`} />
            <Tile label="Net of tax" value={usd(sm.net)} hint={`${usd(sm.tax)} sales tax · ${usd(sm.refunds)} refunded`} />
            <Tile label="Margin" value={pct(sm.margin)} hint="on products with a cost in Haha" />
          </>
        ) : (
          <>
            <Tile label="Orders" value={int(sm.orders)} hint={`${change(sm.orders, p.orders) ?? '—'} vs. the period before`} />
            <Tile label="Items sold" value={int(sm.units)} hint={sm.orders ? `${(sm.units / sm.orders).toFixed(1)} per order` : '—'} />
            <Tile label="Orders a day" value={(sm.orders / Math.max(1, data.range.days)).toFixed(1)} hint={`over ${data.range.days} ${data.range.days === 1 ? 'day' : 'days'}`} />
          </>
        )}
      </div>

      <div className="hb-card vd-section">
        <div className="vd-head">
          <strong>
            {money ? 'Revenue' : 'Orders'} by {data.series.unit}, {data.range.label}
          </strong>
        </div>
        {money ? (
          <Bars id="vd-series" title={`Revenue by ${data.series.unit}`} points={data.series.points.map((pt) => ({ label: pt.label, value: pt.revenue }))} format={usd} />
        ) : (
          <Bars id="vd-series" title={`Orders by ${data.series.unit}`} points={data.series.points.map((pt) => ({ label: pt.label, value: pt.orders }))} format={(v) => `${int(v)} orders`} />
        )}
      </div>

      <div className="vd-two">
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>Orders by hour</strong>
          </div>
          <Bars id="vd-hour" title="Orders by hour of day" points={data.byHour.map((h) => ({ label: hourLabel(h.hour), value: h.orders }))} format={(v) => `${int(v)} orders`} />
        </div>
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>Orders by weekday</strong>
          </div>
          <Bars id="vd-dow" title="Orders by day of week" points={data.byWeekday.map((d) => ({ label: WEEKDAYS[d.dow - 1]!, value: d.orders }))} format={(v) => `${int(v)} orders`} />
        </div>
      </div>

      <div className="vd-two">
        <div className="hb-card pb-scroll">
          <table className="hb-table pb-table">
            <caption className="pb-caption">Sales by machine</caption>
            <thead>
              <tr>
                <th scope="col">Machine</th>
                {money && (
                  <th scope="col" className="hb-num">
                    Revenue
                  </th>
                )}
                <th scope="col" className="hb-num">
                  Orders
                </th>
                <th scope="col" className="hb-num">
                  Items
                </th>
              </tr>
            </thead>
            <tbody>
              {data.machines.map((m) => (
                <tr key={m.id}>
                  <th scope="row">
                    <Link className="vd-link" href={go.machine(s, m.id)}>
                      {m.name}
                    </Link>
                  </th>
                  {money && <td className="hb-num hb-strong">{usd(m.revenue)}</td>}
                  <td className="hb-num">{int(m.orders)}</td>
                  <td className="hb-num">{int(m.units)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="hb-card pb-scroll">
          <table className="hb-table pb-table">
            <caption className="pb-caption">Orders that didn&apos;t turn into money</caption>
            <thead>
              <tr>
                <th scope="col">Not paid</th>
                <th scope="col" className="hb-num">
                  Orders
                </th>
                {money && (
                  <th scope="col" className="hb-num">
                    Amount
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.exceptions.length ? (
                data.exceptions.map((e) => (
                  <tr key={e.status}>
                    <th scope="row">{e.label}</th>
                    <td className="hb-num">{int(e.orders)}</td>
                    {money && <td className="hb-num">{usd(e.amount)}</td>}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="hb-empty">
                    Every order was paid.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="hb-card pb-scroll">
        <table className="hb-table pb-table">
          <caption className="pb-caption">Products</caption>
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col" className="hb-num">
                Sold
              </th>
              {money && (
                <>
                  <th scope="col" className="hb-num">
                    Revenue
                  </th>
                  <th scope="col" className="hb-num">
                    Net
                  </th>
                  <th scope="col" className="hb-num">
                    Margin
                  </th>
                </>
              )}
              <th scope="col" className="hb-num">
                Machines
              </th>
            </tr>
          </thead>
          <tbody>
            {data.products.length ? (
              (money ? data.products : [...data.products].sort((a, b) => b.units - a.units)).map((row) => (
                <tr key={row.productId ?? row.name}>
                  <th scope="row">
                    <Thumb image={row.image} />
                    {row.name}
                  </th>
                  <td className="hb-num">{int(row.units)}</td>
                  {money && (
                    <>
                      <td className="hb-num hb-strong">{usd(row.revenue)}</td>
                      <td className="hb-num">{usd(row.net)}</td>
                      <td className="hb-num">{row.cost !== null && row.net > 0 ? pct((row.net - row.cost) / row.net) : '—'}</td>
                    </>
                  )}
                  <td className="hb-num">{row.machines}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="hb-empty">
                  No sales in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Orders({ data, s, money, tz }: { data: OrdersData; s: VState; money: boolean; tz: string }) {
  const keep = Object.entries({ tab: 'sales', salesView: 'orders', ...(s.from && s.to ? { from: s.from, to: s.to } : { range: s.range }), status: s.status });
  return (
    <>
      <div className="hb-bar" style={{ marginBottom: '1rem' }}>
        <div className="hb-seg" role="group" aria-label="Status">
          {data.filters.statuses.map((st) => (
            <Link key={st.key} href={href(s, { status: st.key, ordersPage: 1 })} aria-pressed={data.filters.status === st.key}>
              {st.label}
            </Link>
          ))}
        </div>
        <form method="get" action="/dashboard" role="search">
          {keep.map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <input type="search" name="search" defaultValue={s.search} className="hb-btn hb-btn--ghost" placeholder="Order no. or product" aria-label="Search orders" maxLength={100} />
        </form>
        <span className="pb-sub" style={{ fontSize: '.85rem' }}>
          {int(data.totals.orders)} orders{money ? ` · ${usd(data.totals.total)}` : ''} · {int(data.totals.units)} items
        </span>
      </div>

      <div className="hb-card pb-scroll">
        <table className="hb-table pb-table">
          <caption className="pb-caption">Orders, {data.range.label}</caption>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Machine</th>
              <th scope="col">Items</th>
              <th scope="col">Status</th>
              {money && (
                <>
                  <th scope="col" className="hb-num">
                    Total
                  </th>
                  <th scope="col" className="hb-num">
                    Refunded
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {data.orders.length ? (
              data.orders.map((o) => (
                <tr key={o.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {at(o.saleAt, tz)}
                    <div className="pb-sub" style={{ fontSize: '.75rem' }}>
                      {o.id}
                    </div>
                  </td>
                  <td>{o.machineName}</td>
                  <td className="pb-sub">{o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.name}`).join(', ') || '—'}</td>
                  <td>
                    <span className={`hb-badge ${PAID_STATUSES.includes(o.status) ? 'hb-badge--good' : 'hb-badge--mute'}`}>{o.statusLabel}</span>
                  </td>
                  {money && (
                    <>
                      <td className="hb-num hb-strong">{usd(o.total)}</td>
                      <td className="hb-num">{o.refunded > 0 ? usd(o.refunded) : '—'}</td>
                    </>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="hb-empty">
                  No orders match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data.pages > 1 && (
        <div className="hb-bar" style={{ marginTop: '.75rem', justifyContent: 'flex-end' }}>
          <span className="pb-sub" style={{ fontSize: '.85rem' }}>
            Page {data.page} of {data.pages}
          </span>
          <span className="hb-stepper">
            {data.page > 1 ? (
              <Link href={href(s, { ordersPage: data.page - 1 })} aria-label="Previous page">
                ‹
              </Link>
            ) : (
              <span aria-disabled="true">‹</span>
            )}
            {data.page < data.pages ? (
              <Link href={href(s, { ordersPage: data.page + 1 })} aria-label="Next page">
                ›
              </Link>
            ) : (
              <span aria-disabled="true">›</span>
            )}
          </span>
        </div>
      )}
    </>
  );
}
