import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { byMachine, machineList } from '@/lib/server/analytics';
import { health, lastRestocks, machineStock } from '@/lib/server/stock';
import { DEVICE_TYPE_LABEL } from '@/lib/haha/types';
import { addDays, ago, duration, fmtDateTime, fmtInt, fmtUsd, startOfDay, ymdIn } from '@/lib/time';
import { MachineSwatch, OnlinePill, PageHead, rowCls, tableWrap, td, th } from '@/components/vend';

export const metadata = { title: 'Machines' };

export default async function MachinesPage() {
  await requirePageUser();
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = new Date();
  const today = ymdIn(now, tz);
  const [list, machines, t, w, m, stock, restocks, lastSales] = await Promise.all([
    machineList(true),
    prisma.machine.findMany(),
    byMachine(startOfDay(today, tz), now),
    byMachine(startOfDay(addDays(today, -6), tz), now),
    byMachine(startOfDay(addDays(today, -29), tz), now),
    machineStock(settings.rules.defaultPar, settings.coverDays),
    lastRestocks(),
    prisma.$queryRaw<{ machineId: string; last: Date }[]>`SELECT "machineId", MAX("saleAt") AS last FROM "Sale" WHERE "status" IN ('PAID','PARTIALLY_PAID','PUSH_SUCCESS') GROUP BY 1`,
  ]);
  const byId = new Map(machines.map((x) => [x.id, x]));
  const last = new Map(lastSales.map((r) => [r.machineId, r.last]));
  const active = list.filter((x) => !x.removed);
  const removed = list.filter((x) => x.removed);

  return (
    <div>
      <PageHead title="Machines" sub={`${active.filter((x) => x.isOnline).length} of ${active.length} online. Revenue is paid orders including tax.`} />
      <div className={tableWrap}>
        <table className="w-full min-w-[980px] text-[13px]">
          <thead className="bg-kraft">
            <tr>
              <th className={th}>Machine</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right!`}>Today</th>
              <th className={`${th} text-right!`}>7 days</th>
              <th className={`${th} text-right!`}>30 days</th>
              <th className={`${th} text-right!`}>Orders (30 d)</th>
              <th className={th}>Last sale</th>
              <th className={th}>Stock</th>
              <th className={th}>Last restock</th>
            </tr>
          </thead>
          <tbody>
            {[...active, ...removed].map((x) => {
              const r = byId.get(x.id)!;
              const h = health(stock.get(x.id) ?? []);
              const rs = restocks.get(x.id);
              return (
                <tr key={x.id} className={`${rowCls} ${x.removed ? 'opacity-60' : ''}`}>
                  <td className={td}>
                    <Link href={`/machines/${encodeURIComponent(x.id)}`} className="group flex items-start gap-2">
                      <span className="mt-1.5">
                        <MachineSwatch color={x.color} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold text-ink group-hover:underline">{x.name}</span>
                        <span className="block text-[12px] text-muted">
                          {r.location || '—'} · {x.id}
                          {r.deviceType ? ` · ${DEVICE_TYPE_LABEL[r.deviceType] ?? r.deviceType}` : ''}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className={td}>
                    <OnlinePill online={x.isOnline} removed={x.removed} />
                    {!x.removed && (
                      <span className="mt-0.5 block text-[11.5px] text-muted">
                        {Math.abs(r.stateSince.getTime() - r.firstSeenAt.getTime()) < 5 * 60_000 ? 'since tracking began' : `for ${duration(now.getTime() - r.stateSince.getTime())}`}
                      </span>
                    )}
                  </td>
                  <td className={`${td} tabular text-right`}>{fmtUsd(t.get(x.id)?.revenue ?? 0)}</td>
                  <td className={`${td} tabular text-right`}>{fmtUsd(w.get(x.id)?.revenue ?? 0)}</td>
                  <td className={`${td} tabular text-right font-semibold text-ink`}>{fmtUsd(m.get(x.id)?.revenue ?? 0)}</td>
                  <td className={`${td} tabular text-right`}>{fmtInt(m.get(x.id)?.orders ?? 0)}</td>
                  <td className={td}>{ago(last.get(x.id))}</td>
                  <td className={td}>
                    {h.products ? (
                      <span className="text-[12.5px]">
                        <strong className="text-danger">{h.out - h.negative}</strong> empty · <strong className="text-amber-strong">{h.low}</strong> low
                        {h.negative > 0 && <span className="block text-[11.5px] text-muted">{h.negative} counts below zero</span>}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className={td}>
                    {rs ? (
                      <>
                        {fmtDateTime(rs.at, tz)}
                        <span className="block text-[11.5px] text-muted">{rs.source === 'app' ? 'Recorded here' : 'Haha app'}{rs.by ? ` · ${rs.by}` : ''}</span>
                      </>
                    ) : (
                      <span className="text-muted">Not recorded</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
