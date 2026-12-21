// Vending › one machine (vending/machine.blade.php): status, uptime, sales, the cooler ("In the machine now"), stock by
// product, the pick list, recent orders, restocks and online/offline history.
import Link from 'next/link';
import type { MachineData } from '@/lib/server/views';
import { Cooler, type CoolerItem, type CoolerSlot } from './Cooler';
import { at, hourLabel, int, pct, plural, usd } from './format';
import { Bars, Online, Pic, StockCount, Tile } from './parts';
import { go, type VState } from './state';

type Uptime = { ratio: number | null; outages: number };
const up = (u: Uptime) => (u.ratio === null ? 'not tracked yet' : `${pct(u.ratio, 1)} online · ${u.outages} ${plural(u.outages, 'outage')}`);

export function Machine({ data, s, money, canRecount, tz }: { data: MachineData; s: VState; money: boolean; canRecount: boolean; tz: string }) {
  const m = data.machine;
  return (
    <>
      <div className="hb-bar" style={{ marginBottom: '1rem' }}>
        <Link className="hb-btn hb-btn--ghost" href={go.back(s)}>
          ‹ Back
        </Link>
        <div>
          <strong style={{ fontSize: '1.2rem' }}>{m.name}</strong> {m.removed ? <span className="hb-badge hb-badge--mute">Removed</span> : <Online on={m.isOnline} />}
          <div className="pb-sub" style={{ fontSize: '.85rem' }}>
            {[m.location, m.id, m.deviceType].filter(Boolean).join(' · ')} · {m.isOnline ? 'online' : 'offline'} since {at(m.stateSince, tz)}
          </div>
        </div>
      </div>

      {m.notes && (
        <div className="hb-card vd-section pb-sub" style={{ whiteSpace: 'pre-line' }}>
          {m.notes}
        </div>
      )}

      {data.alerts.map((a) => (
        <div key={a.id} className="pb-banner" role="status">
          <strong>{a.typeLabel}:</strong> {a.title}
          {a.detail && <> — {a.detail}</>}
        </div>
      ))}

      <div className="vd-tiles">
        {(
          [
            ['Today', data.sales.today],
            ['Last 7 days', data.sales.week],
            ['Last 30 days', data.sales.month],
          ] as const
        ).map(([label, sm]) =>
          money ? (
            <Tile key={label} label={label} value={usd(sm.revenue)} hint={`${int(sm.orders)} orders · ${int(sm.units)} items${sm.margin !== null ? ` · ${pct(sm.margin)} margin` : ''}`} />
          ) : (
            <Tile key={label} label={label} value={`${int(sm.orders)} orders`} hint={`${int(sm.units)} items`} />
          ),
        )}
        <Tile
          label="Uptime"
          value={pct(data.uptime.week.ratio, 1)}
          hint={
            <>
              7 days: {up(data.uptime.week)}
              <br />
              30 days: {up(data.uptime.month)}
            </>
          }
        />
      </div>

      <div className="vd-two">
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>{money ? 'Sales' : 'Orders'}, last 30 days</strong>
          </div>
          {money ? (
            <Bars id="vd-m-daily" title="Sales per day, last 30 days" points={data.daily.map((p) => ({ label: at(`${p.day}T12:00:00Z`, 'UTC', 'day'), value: p.revenue }))} format={usd} />
          ) : (
            <Bars id="vd-m-daily" title="Orders per day, last 30 days" points={data.daily.map((p) => ({ label: at(`${p.day}T12:00:00Z`, 'UTC', 'day'), value: p.orders }))} format={(v) => `${int(v)} orders`} />
          )}
        </div>
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>Orders by hour, last 30 days</strong>
          </div>
          <Bars id="vd-m-hours" title="Orders by hour of day, last 30 days" points={data.byHour.map((h) => ({ label: hourLabel(h.hour), value: h.orders }))} format={(v) => `${int(v)} orders`} />
        </div>
      </div>

      <div className="hb-card vd-section">
        <div className="vd-head">
          <strong>In the machine now</strong>
          {!m.removed && (
            <Link className="hb-btn hb-btn--ghost" href={go.stock(s, m.id)}>
              {canRecount ? 'Recount or restock ›' : 'Stock & restocks ›'}
            </Link>
          )}
        </div>
        <Cooler machine={m} items={JSON.parse(JSON.stringify(data.stock)) as CoolerItem[]} slots={data.slots as CoolerSlot[]} tz={tz} />
      </div>

      <div className="vd-two">
        <div className="hb-card pb-scroll">
          <table className="hb-table pb-table">
            <caption className="pb-caption">Stock by product</caption>
            <thead>
              <tr>
                <th scope="col">Stock by product</th>
                <th scope="col" className="hb-num">
                  In machine
                </th>
                <th scope="col" className="hb-num">
                  Par
                </th>
                <th scope="col" className="hb-num">
                  Sold / day
                </th>
                <th scope="col" className="hb-num">
                  Bring
                </th>
              </tr>
            </thead>
            <tbody>
              {data.stock.length ? (
                data.stock.map((st) => (
                  <tr key={st.productId}>
                    <th scope="row">
                      <Pic image={st.image} />
                      {st.name}
                    </th>
                    <td className="hb-num">
                      <StockCount stock={st.stock} par={st.par} />
                    </td>
                    <td className="hb-num">{st.par}</td>
                    <td className="hb-num">{(st.daily ?? 0).toFixed(1)}</td>
                    <td className="hb-num hb-strong">{st.suggest || '—'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="hb-empty">
                    No shelf layout from Haha yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="hb-card vd-section">
          <div className="vd-head">
            <strong>Pick list</strong>
            <span className="pb-sub" style={{ fontSize: '.8rem' }}>
              sold {data.pickList.sinceRestock ? `since the restock on ${at(data.pickList.since, tz)}` : 'in the last 7 days (no restock recorded)'}
            </span>
          </div>
          <table className="hb-table pb-table">
            <caption className="pb-caption">Pick list</caption>
            <tbody>
              {data.pickList.lines.length ? (
                data.pickList.lines.map((line) => (
                  <tr key={line.productId ?? line.name}>
                    <th scope="row">
                      <Pic image={line.image} />
                      {line.name}
                    </th>
                    <td className="hb-num hb-strong">{line.units}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="hb-empty">Nothing sold since.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="vd-two">
          <div className="hb-card pb-scroll">
            <table className="hb-table pb-table">
              <caption className="pb-caption">Recent orders</caption>
              <thead>
                <tr>
                  <th scope="col">Recent orders</th>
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
                      <td className="pb-sub">{o.items || '—'}</td>
                      <td>{o.statusLabel}</td>
                      {money && <td className="hb-num">{usd(o.total)}</td>}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={money ? 4 : 3} className="hb-empty">
                      No orders yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        <div className="hb-card pb-scroll">
          <table className="hb-table pb-table">
            <caption className="pb-caption">Restocks and status changes</caption>
            <thead>
              <tr>
                <th scope="col">Restocks</th>
                <th scope="col">By</th>
                <th scope="col">Where</th>
              </tr>
            </thead>
            <tbody>
              {data.history.length ? (
                data.history.map((h, n) => (
                  <tr key={n}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {at(h.at, tz)}
                      <div className="pb-sub" style={{ fontSize: '.8rem' }}>
                        {h.what}
                        {h.note && <> · {h.note}</>}
                      </div>
                    </td>
                    <td>{h.who ?? '—'}</td>
                    <td className="pb-sub">{h.source}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="hb-empty">
                    No restocks recorded.
                  </td>
                </tr>
              )}
            </tbody>
            <thead>
              <tr>
                <th scope="col" colSpan={3}>
                  Online / offline
                </th>
              </tr>
            </thead>
            <tbody>
              {data.events.length ? (
                data.events.map((e, n) => (
                  <tr key={n}>
                    <td colSpan={3}>
                      <Online on={e.online} /> {at(e.at, tz)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="hb-empty">
                    No changes seen yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
