// Vending › Machines (vending/machines.blade.php).
import Link from 'next/link';
import type { MachinesData } from '@/lib/server/views';
import { ago, at, int, usd } from './format';
import { Online } from './parts';
import { go, type VState } from './state';

export function Machines({ data, s, money, tz }: { data: MachinesData; s: VState; money: boolean; tz: string }) {
  const now = Date.now();
  return (
    <div className="hb-card pb-scroll">
      <table className="hb-table pb-table">
        <caption className="pb-caption">Machines</caption>
        <thead>
          <tr>
            <th scope="col">Machine</th>
            <th scope="col">Status</th>
            <>
                <th scope="col" className="hb-num">
                  Today
                </th>
                <th scope="col" className="hb-num">
                  7 days
                </th>
                <th scope="col" className="hb-num">
                  30 days
                </th>
            </>
            <th scope="col">Stock</th>
            <th scope="col">Last restock</th>
            <th scope="col">Last sale</th>
          </tr>
        </thead>
        <tbody>
          {data.machines.length ? (
            data.machines.map((m) => {
              const days = m.lastRestock ? Math.floor((now - new Date(m.lastRestock.at).getTime()) / 86400_000) : null;
              return (
                <tr key={m.id} className="vd-clickable" style={m.removed ? { opacity: 0.6 } : undefined}>
                  <th scope="row">
                    <Link className="vd-link" href={go.machine(s, m.id)}>
                      {m.name}
                    </Link>
                    <div className="pb-sub" style={{ fontWeight: 400, fontSize: '.8rem' }}>
                      {[m.location, m.id, m.deviceType].filter(Boolean).join(' · ')}
                    </div>
                  </th>
                  <td>
                    {m.removed ? (
                      <span className="hb-badge hb-badge--mute">Removed</span>
                    ) : (
                      <>
                        <Online on={m.isOnline} />
                        <div className="pb-sub" style={{ fontSize: '.75rem' }}>
                          since {at(m.stateSince, tz)}
                        </div>
                      </>
                    )}
                  </td>
                  {(['today', 'week', 'month'] as const).map((span) =>
                    money ? (
                      <td key={span} className="hb-num">
                        {usd(m.sales?.[span]?.revenue ?? 0)}
                        <div className="pb-sub" style={{ fontSize: '.75rem' }}>
                          {int(m.sales?.[span]?.orders ?? 0)} orders
                        </div>
                      </td>
                    ) : (
                      <td key={span} className="hb-num">
                        {int(m.sales?.[span]?.orders ?? 0)} orders
                        <div className="pb-sub" style={{ fontSize: '.75rem' }}>
                          {int(m.sales?.[span]?.units ?? 0)} items
                        </div>
                      </td>
                    ),
                  )}
                  <td>
                    {m.stock.products === 0 ? (
                      <span className="pb-sub">—</span>
                    ) : (
                      <>
                        {m.stock.ok} OK · <span className={m.stock.out > 0 ? 'hb-strong' : undefined}>{m.stock.out} empty</span> · {m.stock.low} low
                        {m.stock.negative > 0 && (
                          <div className="pb-sub" style={{ fontSize: '.75rem' }}>
                            {m.stock.negative} counts below zero
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td>
                    {m.lastRestock ? (
                      <>
                        {at(m.lastRestock.at, tz)}
                        {data.restockDays > 0 && days !== null && days >= data.restockDays && (
                          <div>
                            <span className="hb-badge hb-badge--warn">{days} days ago</span>
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="pb-sub">None recorded</span>
                    )}
                  </td>
                  <td>{ago(m.lastSaleAt)}</td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={8} className="hb-empty">
                No machines.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
