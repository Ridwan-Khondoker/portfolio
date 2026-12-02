import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { machineList } from '@/lib/server/analytics';
import { lastRestocks } from '@/lib/server/stock';
import { fmtDateTime } from '@/lib/time';
import { Empty, MachineSwatch, PageHead, rowCls, tableWrap, td, th } from '@/components/vend';

export const metadata = { title: 'Restocks' };

export default async function RestocksPage() {
  await requirePageUser();
  const { timeZone: tz, rules } = await loadSettings();
  const [machines, last, visits, ops] = await Promise.all([
    machineList(true),
    lastRestocks(),
    prisma.restockVisit.findMany({ orderBy: { at: 'desc' }, take: 200 }),
    prisma.restockRecord.findMany({ orderBy: { at: 'desc' }, take: 200 }),
  ]);
  const mById = new Map(machines.map((m) => [m.id, m]));
  const now = Date.now();
  const log = [
    ...visits.map((v) => ({ k: `v${v.id}`, at: v.at, machineId: v.machineId, what: 'Restocked', source: 'Recorded here', who: v.userEmail, note: v.note })),
    ...ops.map((o) => ({ k: `h${o.id}`, at: o.at, machineId: o.machineId, what: o.opLabel, source: 'Haha app', who: o.operatorName || o.operatorEmail, note: null as string | null })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <div>
      <PageHead title="Restocks" sub="Restock visits recorded here, plus restocks and stock adjustments made in the Haha app." />
      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {machines
          .filter((m) => !m.removed)
          .map((m) => {
            const r = last.get(m.id);
            const days = r ? Math.floor((now - r.at.getTime()) / 86400_000) : null;
            const due = days !== null && rules.restockDays > 0 && days >= rules.restockDays;
            return (
              <Link key={m.id} href={`/machines/${encodeURIComponent(m.id)}`} className="rounded-xl border border-line bg-paper p-4 transition-shadow hover:shadow-[var(--shadow-card)]">
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <MachineSwatch color={m.color} />
                  {m.name}
                </p>
                <p className={`tabular mt-2 text-[20px] font-semibold ${due ? 'text-danger' : 'text-ink'}`}>{days === null ? 'Not recorded' : days === 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'} ago`}</p>
                <p className="text-[12px] text-muted">{r ? `${fmtDateTime(r.at, tz)}${r.by ? ` · ${r.by}` : ''}` : 'Open the machine and tap “Mark restocked” after the next visit'}</p>
              </Link>
            );
          })}
      </div>
      {log.length ? (
        <div className={tableWrap}>
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="bg-kraft">
              <tr>
                <th className={th}>When</th>
                <th className={th}>Machine</th>
                <th className={th}>What</th>
                <th className={th}>Who</th>
                <th className={th}>Where</th>
                <th className={th}>Note</th>
              </tr>
            </thead>
            <tbody>
              {log.map((r) => {
                const m = mById.get(r.machineId);
                return (
                  <tr key={r.k} className={rowCls}>
                    <td className={`${td} whitespace-nowrap`}>{fmtDateTime(r.at, tz)}</td>
                    <td className={td}>
                      <Link href={`/machines/${encodeURIComponent(r.machineId)}`} className="flex items-center gap-1.5 hover:underline">
                        <MachineSwatch color={m?.color ?? '#64748B'} />
                        {m?.name ?? r.machineId}
                      </Link>
                    </td>
                    <td className={`${td} text-ink`}>{r.what}</td>
                    <td className={td}>{r.who ?? '—'}</td>
                    <td className={`${td} text-muted`}>{r.source}</td>
                    <td className={`${td} text-muted`}>{r.note ?? ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No restocks recorded yet.</Empty>
      )}
      <p className="mt-2 text-[12px] text-muted">The Haha log comes from its API (synced every 10 minutes). Haha keeps its stock counts right only when restocks are done through its app.</p>
    </div>
  );
}
