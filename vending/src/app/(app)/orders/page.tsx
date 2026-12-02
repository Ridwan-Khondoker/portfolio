import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { machineList } from '@/lib/server/analytics';
import { filterQuery, orderTotals, orderWhere, parseOrderFilters, STATUS_FILTERS } from '@/lib/server/orders';
import { sp, type SearchParams } from '@/lib/server/params';
import { isPaidStatus } from '@/lib/haha/types';
import { fmtDateTime, fmtInt, fmtUsd } from '@/lib/time';
import { inputClass } from '@/components/ui/Field';
import { buttonClass } from '@/components/ui/Button';
import { Empty, MachineSwatch, PageHead, RangeBar, StatusTag, rowCls, tableWrap, td, th } from '@/components/vend';

export const metadata = { title: 'Orders' };
const PAGE = 50;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePageUser();
  const params = await searchParams;
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const f = await parseOrderFilters(params, tz);
  const page = Math.max(1, Math.min(10_000, Number(sp(params, 'page')) || 1));
  const where = orderWhere(f);
  const [machines, totals, rows] = await Promise.all([
    machineList(true),
    orderTotals(where),
    prisma.sale.findMany({ where, orderBy: { saleAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE, include: { items: { select: { productName: true, quantity: true }, orderBy: { line: 'asc' } } } }),
  ]);
  const mById = new Map(machines.map((m) => [m.id, m]));
  const pages = Math.max(1, Math.ceil(totals.orders / PAGE));

  return (
    <div>
      <PageHead
        title="Orders"
        sub={`${fmtInt(totals.orders)} orders · ${fmtUsd(totals.total)} · ${fmtInt(totals.units)} items · ${f.range.label}`}
        actions={
          <a href={`/api/export/orders?${filterQuery(f)}`} className={buttonClass('ghost', 'sm')}>
            Download CSV
          </a>
        }
      />
      <RangeBar range={f.range} path="/orders" keep={{ machine: f.machine, status: f.status === 'paid' ? undefined : f.status, q: f.q || undefined }} />

      <form method="get" action="/orders" className="mb-4 flex flex-wrap items-end gap-2">
        {f.range.key === 'custom' ? (
          <>
            <input type="hidden" name="from" value={f.range.from} />
            <input type="hidden" name="to" value={f.range.to} />
          </>
        ) : (
          <input type="hidden" name="range" value={f.range.key} />
        )}
        <div>
          <label htmlFor="o-machine" className="block text-[12px] font-medium text-muted">
            Machine
          </label>
          <select id="o-machine" name="machine" defaultValue={f.machine ?? ''} className={`${inputClass} mt-1 w-auto! py-1.5!`}>
            <option value="">All machines</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.removed ? ' (removed)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="o-status" className="block text-[12px] font-medium text-muted">
            Status
          </label>
          <select id="o-status" name="status" defaultValue={f.status} className={`${inputClass} mt-1 w-auto! py-1.5!`}>
            {STATUS_FILTERS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="o-q" className="block text-[12px] font-medium text-muted">
            Product or order no.
          </label>
          <input id="o-q" name="q" defaultValue={f.q} placeholder="e.g. Red Bull" className={`${inputClass} mt-1 w-56! py-1.5!`} />
        </div>
        <button type="submit" className={buttonClass('primary', 'sm')}>
          Filter
        </button>
        {(f.machine || f.q || f.status !== 'paid') && (
          <Link href={`/orders?${filterQuery({ ...f, machine: undefined, q: '', status: 'paid' })}`} className={buttonClass('link', 'sm')}>
            Clear
          </Link>
        )}
      </form>

      {rows.length ? (
        <>
          <div className={tableWrap}>
            <table className="w-full min-w-[900px] text-[13px]">
              <thead className="bg-kraft">
                <tr>
                  <th className={th}>Time</th>
                  <th className={th}>Machine</th>
                  <th className={th}>Items</th>
                  <th className={`${th} text-right!`}>Qty</th>
                  <th className={`${th} text-right!`}>Tax</th>
                  <th className={`${th} text-right!`}>Total</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const m = mById.get(s.machineId);
                  return (
                    <tr key={s.id} className={rowCls}>
                      <td className={`${td} whitespace-nowrap`}>
                        <Link href={`/orders/${encodeURIComponent(s.id)}`} className="text-ink hover:underline">
                          {fmtDateTime(s.saleAt, tz)}
                        </Link>
                      </td>
                      <td className={`${td} whitespace-nowrap`}>
                        <span className="flex items-center gap-1.5">
                          <MachineSwatch color={m?.color ?? '#64748B'} />
                          {m?.name ?? s.machineId}
                        </span>
                      </td>
                      <td className={`${td} max-w-[420px]`}>
                        <Link href={`/orders/${encodeURIComponent(s.id)}`} className="line-clamp-2 hover:underline">
                          {s.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.productName}`).join(', ') || <span className="text-muted">No items</span>}
                        </Link>
                      </td>
                      <td className={`${td} tabular text-right`}>{s.units}</td>
                      <td className={`${td} tabular text-right text-muted`}>{fmtUsd(Number(s.tax))}</td>
                      <td className={`${td} tabular text-right font-semibold ${isPaidStatus(s.status) ? 'text-ink' : 'text-muted line-through'}`}>{fmtUsd(Number(s.total) - Number(s.refunded))}</td>
                      <td className={td}>
                        <StatusTag status={s.status} refunded={Number(s.refunded) > 0} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-3 flex items-center justify-between text-[13px]">
              <span className="text-muted">
                Page {page} of {pages}
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <Link className={buttonClass('ghost', 'sm')} href={`/orders?${filterQuery(f, { page: String(page - 1) })}`}>
                    ← Newer
                  </Link>
                )}
                {page < pages && (
                  <Link className={buttonClass('ghost', 'sm')} href={`/orders?${filterQuery(f, { page: String(page + 1) })}`}>
                    Older →
                  </Link>
                )}
              </span>
            </nav>
          )}
        </>
      ) : (
        <Empty>No orders match these filters.</Empty>
      )}
    </div>
  );
}

