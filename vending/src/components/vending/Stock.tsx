// Vending › Stock & restocks (vending/stock.blade.php): pick a machine, see it as it stands (the cooler, shelf by
// shelf), what to bring and what's low; recount the shelf after a visit; and the restock log.
import Link from 'next/link';
import type { StockData } from '@/lib/server/views';
import { at } from './format';
import { StockMachine, type StockMachineData } from './StockMachine';
import { go, href, type VState } from './state';

export function Stock({ data, s, tz, canRecount, seesSales, email }: { data: StockData; s: VState; tz: string; canRecount: boolean; seesSales: boolean; email: string }) {
  const selected = data.machines.find((x) => x.id === s.stockMachine) ?? data.machines[0] ?? null;
  const log = data.log.filter((r) => r.machineId === selected?.id).slice(0, 25);
  const rules = data.rules;
  return (
    <>
      <div className="vs-chips" role="tablist" aria-label="Machine">
        {data.machines.map((x) => (
          <Link key={x.id} role="tab" href={href(s, { stockMachine: x.id })} aria-selected={selected?.id === x.id} className={`vs-chip${selected?.id === x.id ? ' vs-chip--on' : ''}`}>
            <span className={`vs-dot${x.isOnline ? '' : ' vs-dot--off'}`} aria-hidden="true" />
            <span className="vs-chip__name">{x.name}</span>
            <span className="vs-chip__meta">
              {x.health.ok}/{x.health.products} OK{x.restockDue ? ' · due' : ''}
            </span>
          </Link>
        ))}
      </div>

      {selected === null ? (
        <div className="hb-card hb-empty" style={{ padding: '2rem' }}>
          No machines to show.
        </div>
      ) : (
        <>
          <StockMachine
            key={selected.id}
            m={JSON.parse(JSON.stringify(selected)) as StockMachineData}
            tz={tz}
            canRecount={canRecount}
            seesSales={seesSales}
            email={email}
            machineHref={go.machine(s, selected.id)}
          />

          <div className="hb-card pb-scroll">
            <table className="hb-table pb-table">
              <caption className="pb-caption">Restock log, {selected.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Restock log</th>
                  <th scope="col">What</th>
                  <th scope="col">By</th>
                  <th scope="col">Recorded in</th>
                </tr>
              </thead>
              <tbody>
                {log.length ? (
                  log.map((r, n) => (
                    <tr key={n}>
                      <td style={{ whiteSpace: 'nowrap' }}>{at(r.at, tz)}</td>
                      <td>
                        {r.what}
                        {r.note && (
                          <div className="pb-sub" style={{ fontSize: '.8rem' }}>
                            {r.note}
                          </div>
                        )}
                      </td>
                      <td>{r.who ?? '—'}</td>
                      <td className="pb-sub">{r.source}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="hb-empty">
                      No restocks recorded for this machine yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="pb-sub" style={{ fontSize: '.85rem', marginTop: '.5rem' }}>
        Low = at or below par ({rules.defaultPar} unless set per product). Restock due after {rules.restockDays} days. Bring = enough for {rules.coverDays ?? 7} days. Restocks are recorded here or in the Haha app.
      </p>
    </>
  );
}
