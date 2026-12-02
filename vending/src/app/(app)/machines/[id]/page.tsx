import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { hasRole } from '@/lib/security/roles';
import { loadSettings, productImageUrl } from '@/lib/server/settings';
import { byHour, daily, machineList, products, summary } from '@/lib/server/analytics';
import { lastRestocks, machineStock, soldSince } from '@/lib/server/stock';
import { uptime } from '@/lib/server/uptime';
import { DEVICE_TYPE_LABEL, STATUS_LABEL, isPaidStatus } from '@/lib/haha/types';
import { addDays, ago, duration, fmtDateTime, fmtDay, fmtInt, fmtPct, fmtUsd, startOfDay, ymdIn } from '@/lib/time';
import { Kpi } from '@/components/Kpi';
import { Card, SectionTitle } from '@/components/ui/Card';
import { ActionForm, Submit } from '@/components/ui/ActionForm';
import { inputClass } from '@/components/ui/Field';
import { Columns } from '@/components/charts/Charts';
import { PrintButton } from '@/components/PrintButton';
import { Empty, OnlinePill, PageHead, ProductThumb, StockBadge, rowCls, tableWrap, td, th } from '@/components/vend';
import { markRestockedAction, undoRestockAction, updateMachineAction } from './actions';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await prisma.machine.findUnique({ where: { id: decodeURIComponent(id) }, select: { name: true, displayName: true } });
  return { title: m ? m.displayName || m.name : 'Machine' };
}

export default async function MachinePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const id = decodeURIComponent((await params).id);
  const m = await prisma.machine.findUnique({ where: { id } });
  if (!m) notFound();
  const canEdit = hasRole(user.role, 'EDITOR');
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = new Date();
  const today = ymdIn(now, tz);
  const d30 = { from: addDays(today, -29), to: today, fromAt: startOfDay(addDays(today, -29), tz), toAt: startOfDay(addDays(today, 1), tz) };
  const restock = (await lastRestocks()).get(id);
  const pickSince = restock?.at ?? startOfDay(addDays(today, -6), tz);

  const [colors, tSum, wSum, mSum, up7, series, hours, top, recent, stockMap, sold, slots, visits, hahaOps, events] = await Promise.all([
    machineList(true),
    summary(startOfDay(today, tz), now, id),
    summary(startOfDay(addDays(today, -6), tz), now, id),
    summary(d30.fromAt, now, id),
    uptime(id, new Date(now.getTime() - 7 * 86400_000), now),
    daily(d30, tz, id),
    byHour(d30.fromAt, now, tz, id),
    products(d30.fromAt, now, id, 10),
    prisma.sale.findMany({ where: { machineId: id }, orderBy: { saleAt: 'desc' }, take: 15, include: { items: { select: { productName: true, quantity: true } } } }),
    machineStock(settings.rules.defaultPar, settings.coverDays, id),
    soldSince(id, pickSince),
    prisma.slot.findMany({ where: { machineId: id }, orderBy: [{ rack: 'asc' }, { row: 'asc' }, { col: 'asc' }] }),
    prisma.restockVisit.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 10 }),
    prisma.restockRecord.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 10 }),
    prisma.machineEvent.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 12 }),
  ]);
  const color = colors.find((c) => c.id === id)?.color ?? '#64748B';
  const name = m.displayName || m.name;
  const stock = stockMap.get(id) ?? [];
  const stockBy = new Map(stock.map((s) => [s.productId, s]));
  const soldBy = new Map(sold.map((s) => [s.productId ?? s.name, s]));
  const images = new Map((await prisma.product.findMany({ where: { id: { in: slots.map((s) => s.productId).filter(Boolean) as string[] } }, select: { id: true, image: true } })).map((p) => [p.id, p.image]));

  // Pick list: everything sold since the last restock, plus anything low by Haha's count that didn't sell.
  const pick = [
    ...sold.map((s) => ({ key: s.productId ?? s.name, name: s.name, image: s.image, soldSince: s.units, st: s.productId ? stockBy.get(s.productId) : undefined })),
    ...stock.filter((s) => !soldBy.has(s.productId) && s.stock >= 0 && s.stock <= s.par).map((s) => ({ key: s.productId, name: s.name, image: s.image, soldSince: 0, st: s })),
  ];
  const pickUnits = pick.reduce((a, p) => a + p.soldSince, 0);

  const racks = [...new Set(slots.map((s) => s.rack))];

  return (
    <div>
      <p className="mb-2 text-[13px] print:hidden">
        <Link href="/machines" className="text-muted hover:text-ink">
          ← Machines
        </Link>
      </p>
      <PageHead
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-[4px]" style={{ background: color }} />
            {name}
            <OnlinePill online={m.isOnline} removed={m.removed} />
          </span>
        }
        sub={
          <>
            {m.location || 'No address in Haha'} · {m.id} · {stateText(m, now, tz)}
            {m.displayName && m.displayName !== m.name ? ` · Haha name “${m.name}”` : ''}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Today" icon="coins" value={fmtUsd(tSum.revenue)} sub={`${tSum.orders} orders`} />
        <Kpi label="Last 7 days" icon="calendar" accent="blue" value={fmtUsd(wSum.revenue)} sub={`${wSum.orders} orders · ${fmtUsd(wSum.revenue / 7)}/day`} />
        <Kpi label="Last 30 days" icon="trend" accent="green" value={fmtUsd(mSum.revenue)} sub={`${mSum.orders} orders · avg ${fmtUsd(mSum.avgOrder)}`} />
        <Kpi label="Gross margin (30 d)" icon="percent" accent="purple" value={fmtPct(mSum.margin)} sub={mSum.margin === null ? 'No product costs in Haha' : 'After tax and product cost'} />
        <Kpi
          label="Uptime (7 d)"
          icon="wave"
          accent={up7.ratio !== null && up7.ratio < 0.98 ? 'red' : 'sky'}
          value={up7.ratio === null ? '—' : fmtPct(up7.ratio, up7.ratio < 1 ? 1 : 0)}
          sub={up7.ratio === null ? 'Tracking since our first sync' : `${up7.outages} outage${up7.outages === 1 ? '' : 's'}, ${duration(up7.offlineMs)} offline${up7.coveredMs < 7 * 86400_000 - 3600_000 ? ` (tracked ${duration(up7.coveredMs)})` : ''}`}
        />
      </div>

      <SectionTitle sub={restock ? `Since ${fmtDateTime(restock.at, tz)} (${restock.source === 'app' ? 'recorded here' : 'Haha restock'}${restock.by ? `, ${restock.by}` : ''})` : 'No restock recorded yet: showing the last 7 days of sales'}>
        Restock pick list
      </SectionTitle>
      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <p className="text-[13px] text-body">
              <strong className="text-ink">{fmtInt(pickUnits)}</strong> items sold across <strong className="text-ink">{sold.length}</strong> products since then. Bring at least these to put the machine back where it was.
            </p>
            <PrintButton label="Print pick list" />
          </div>
          {pick.length ? (
            <div className={tableWrap}>
              <table className="w-full min-w-[640px] text-[13px]">
                <thead className="bg-kraft">
                  <tr>
                    <th className={th}>Product</th>
                    <th className={`${th} text-right!`}>{restock ? 'Sold since restock' : 'Sold, last 7 days'}</th>
                    <th className={th}>Haha count</th>
                    <th className={`${th} text-right!`}>Sells / day</th>
                    <th className={`${th} text-right!`}>Suggested to bring</th>
                  </tr>
                </thead>
                <tbody>
                  {pick.map((p) => (
                    <tr key={p.key} className={rowCls}>
                      <td className={td}>
                        <span className="flex items-center gap-2.5">
                          <ProductThumb src={productImageUrl(p.image)} name={p.name} size={30} />
                          <span className="text-ink">{p.name}</span>
                        </span>
                      </td>
                      <td className={`${td} tabular text-right font-semibold text-ink`}>{p.soldSince || '—'}</td>
                      <td className={td}>{p.st ? <StockBadge stock={p.st.stock} par={p.st.par} /> : <span className="text-[12px] text-muted">Not on planogram</span>}</td>
                      <td className={`${td} tabular text-right`}>{p.st ? p.st.daily.toFixed(1) : '—'}</td>
                      <td className={`${td} tabular text-right`}>{p.st ? Math.max(p.st.suggest, p.soldSince) : p.soldSince}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nothing sold since the last restock, and nothing below par.</Empty>
          )}
          <p className="mt-2 text-[12px] text-muted">
            Suggested = enough for {settings.coverDays} days at the last 14 days&apos; pace and at least par + 1, minus what Haha counts as on hand (counts below zero count as empty), and never less than what sold.
          </p>
        </div>
        <div className="min-w-0 space-y-4 print:hidden">
          {canEdit && (
            <Card title="Record a restock">
              <ActionForm action={markRestockedAction} resetOnSuccess>
                <input type="hidden" name="machineId" value={m.id} />
                <label htmlFor="note" className="text-[12.5px] font-medium text-body">
                  Note (optional)
                </label>
                <input id="note" name="note" maxLength={500} placeholder="e.g. Full restock, swapped Fanta for Sprite" className={`${inputClass} mt-1`} />
                <div className="mt-3">
                  <Submit variant="brand">Mark restocked now</Submit>
                </div>
              </ActionForm>
              <p className="mt-2 text-[12px] text-muted">The pick list starts again from this moment. Also restock through the Haha app so its stock counts stay right.</p>
            </Card>
          )}
          <Card title="Restock history">
            {visits.length || hahaOps.length ? (
              <ul className="divide-y divide-line-soft text-[13px]">
                {[
                  ...visits.map((v) => ({ k: `v${v.id}`, at: v.at, what: 'Restocked (recorded here)', who: v.userEmail, note: v.note, visitId: v.id })),
                  ...hahaOps.map((o) => ({ k: `h${o.id}`, at: o.at, what: `${o.opLabel} (Haha app)`, who: o.operatorName || o.operatorEmail, note: null as string | null, visitId: null as string | null })),
                ]
                  .sort((a, b) => b.at.getTime() - a.at.getTime())
                  .slice(0, 10)
                  .map((r) => (
                    <li key={r.k} className="flex items-start justify-between gap-2 py-2">
                      <div>
                        <p className="text-ink">{r.what}</p>
                        <p className="text-[12px] text-muted">
                          {fmtDateTime(r.at, tz)}
                          {r.who ? ` · ${r.who}` : ''}
                          {r.note ? ` · ${r.note}` : ''}
                        </p>
                      </div>
                      {canEdit && r.visitId && (
                        <ActionForm action={undoRestockAction}>
                          <input type="hidden" name="visitId" value={r.visitId} />
                          <Submit variant="link" size="sm" confirm="Remove this restock record?">
                            Remove
                          </Submit>
                        </ActionForm>
                      )}
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">No restocks recorded yet.</p>
            )}
          </Card>
        </div>
      </div>

      <SectionTitle sub={m.planogramAt ? `Layout last changed ${fmtDateTime(m.planogramAt, tz)} · counts synced ${ago(m.stockSyncedAt)}` : undefined}>Shelves</SectionTitle>
      {slots.length ? (
        <div className="space-y-4">
          {racks.map((rack) => {
            const rows = [...new Set(slots.filter((s) => s.rack === rack).map((s) => s.row))];
            return (
              <Card key={rack} title={racks.length > 1 ? `Door ${rack}` : undefined} className="overflow-hidden">
                <div className="space-y-3">
                  {rows.map((row) => (
                    <div key={row}>
                      <p className="mb-1.5 text-[11.5px] font-semibold text-muted">Shelf {row}</p>
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2">
                        {slots
                          .filter((s) => s.rack === rack && s.row === row)
                          .map((s) => {
                            const st = s.productId ? stockBy.get(s.productId) : undefined;
                            return (
                              <div key={`${s.col}`} className={`rounded-lg border p-2 ${!s.productId ? 'border-dashed border-line bg-kraft' : 'border-line bg-paper'}`}>
                                {s.productId ? (
                                  <>
                                    <div className="flex items-start gap-1.5">
                                      <ProductThumb src={productImageUrl(images.get(s.productId))} name={s.productName || s.productId} size={28} />
                                      <p className="line-clamp-2 text-[11.5px] leading-tight text-ink" title={s.productName || s.productId}>
                                        {s.productName || s.productId}
                                      </p>
                                    </div>
                                    <div className="mt-1.5">
                                      <StockBadge stock={s.stock} par={st?.par ?? settings.rules.defaultPar} />
                                    </div>
                                  </>
                                ) : (
                                  <p className="text-[11.5px] text-muted">Empty slot</p>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Empty>No shelf layout from Haha yet (it syncs every 10 minutes).</Empty>
      )}

      <SectionTitle>Sales, last 30 days</SectionTitle>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Revenue by day" note={`Total ${fmtUsd(mSum.revenue)} from ${mSum.orders} orders.`}>
          <Columns
            labels={series.days.map((d) => fmtDay(d))}
            values={series.days.map((d) => series.rows.filter((r) => r.day === d).reduce((a, r) => a + r.revenue, 0))}
            extra={series.days.map((d) => `${series.rows.filter((r) => r.day === d).reduce((a, r) => a + r.orders, 0)} orders`)}
            kind="money"
            color={color}
            label={`${name}: revenue by day, last 30 days`}
          />
        </Card>
        <Card title="Orders by hour of day" note="When to restock: the quietest hours are the best time for a visit.">
          <Columns labels={hours.map((h) => hourLabel(h.hour))} values={hours.map((h) => h.orders)} kind="count" color={color} label={`${name}: orders by hour of day, last 30 days`} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Top products (30 days)">
          {top.length ? (
            <table className="w-full text-[13px]">
              <thead>
                <tr>
                  <th className={`${th} pl-0!`}>Product</th>
                  <th className={`${th} text-right!`}>Units</th>
                  <th className={`${th} pr-0! text-right!`}>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {top.map((p) => (
                  <tr key={p.productId ?? p.name} className="border-t border-line-soft">
                    <td className={`${td} pl-0`}>
                      <span className="flex items-center gap-2">
                        <ProductThumb src={productImageUrl(p.image)} name={p.name} size={26} />
                        {p.name}
                      </span>
                    </td>
                    <td className={`${td} tabular text-right`}>{p.units}</td>
                    <td className={`${td} tabular pr-0 text-right text-ink`}>{fmtUsd(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No sales in the last 30 days.</Empty>
          )}
        </Card>
        <Card title="Latest orders" actions={<Link href={`/orders?machine=${encodeURIComponent(m.id)}`} className="text-[13px] font-medium text-amber-strong hover:underline">All orders →</Link>}>
          <ul className="divide-y divide-line-soft">
            {recent.map((s) => (
              <li key={s.id}>
                <Link href={`/orders/${encodeURIComponent(s.id)}`} className="flex items-center justify-between gap-3 py-2 hover:bg-kraft">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] text-ink">{s.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.productName}`).join(', ') || STATUS_LABEL[s.status]}</span>
                    <span className="block text-[12px] text-muted">{fmtDateTime(s.saleAt, tz)}</span>
                  </span>
                  <span className={`tabular text-[13px] font-semibold ${isPaidStatus(s.status) ? 'text-ink' : 'text-muted'}`}>{isPaidStatus(s.status) ? fmtUsd(Number(s.total)) : STATUS_LABEL[s.status] || s.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Connection history" note="Recorded by our sync, which checks every 2 minutes.">
          {events.length ? (
            <ul className="divide-y divide-line-soft text-[13px]">
              {events.map((e) => (
                <li key={String(e.id)} className="flex items-center justify-between py-2">
                  <OnlinePill online={e.online} />
                  <span className="text-muted">{fmtDateTime(e.at, tz)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">No changes recorded yet.</p>
          )}
        </Card>
        <Card title="Device">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-muted">Sticker no.</dt>
            <dd className="text-ink">{m.id}</dd>
            <dt className="text-muted">Type</dt>
            <dd className="text-ink">{m.deviceType ? (DEVICE_TYPE_LABEL[m.deviceType] ?? m.deviceType) : '—'}</dd>
            <dt className="text-muted">Doors / shelves</dt>
            <dd className="text-ink">
              {m.numberOfDoors ?? '—'} / {m.numberOfLayers ?? '—'}
            </dd>
            <dt className="text-muted">Haha status</dt>
            <dd className="text-ink">{m.status ?? '—'}</dd>
            <dt className="text-muted">Activated</dt>
            <dd className="text-ink">{m.activatedAt ? fmtDateTime(m.activatedAt, tz) : '—'}</dd>
            <dt className="text-muted">SIM (ICCID)</dt>
            <dd className="font-mono text-[12px] text-ink">{m.networkCard || '—'}</dd>
            <dt className="text-muted">Time zone</dt>
            <dd className="text-ink">{m.timeZone ?? '—'}</dd>
          </dl>
          {canEdit && (
            <ActionForm action={updateMachineAction} className="mt-4 border-t border-line-soft pt-4 print:hidden">
              <input type="hidden" name="machineId" value={m.id} />
              <label htmlFor="displayName" className="text-[12.5px] font-medium text-body">
                Display name
              </label>
              <input id="displayName" name="displayName" defaultValue={m.displayName ?? ''} placeholder={m.name} maxLength={80} className={`${inputClass} mt-1`} />
              <label htmlFor="notes" className="mt-3 block text-[12.5px] font-medium text-body">
                Notes for the team
              </label>
              <textarea id="notes" name="notes" defaultValue={m.notes ?? ''} rows={3} maxLength={2000} placeholder="Access code, contact at the building, parking…" className={`${inputClass} mt-1`} />
              <div className="mt-3">
                <Submit variant="ghost" size="sm">
                  Save
                </Submit>
              </div>
            </ActionForm>
          )}
          {!canEdit && m.notes && <p className="mt-3 border-t border-line-soft pt-3 text-[13px] whitespace-pre-line">{m.notes}</p>}
        </Card>
      </div>
    </div>
  );
}

function hourLabel(h: number): string {
  return h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`;
}

/** "online for 3 h" — or, when the state hasn't changed since we started tracking, say so instead of a misleading duration. */
function stateText(m: { isOnline: boolean; stateSince: Date; firstSeenAt: Date }, now: Date, tz: string): string {
  const word = m.isOnline ? 'online' : 'offline';
  if (Math.abs(m.stateSince.getTime() - m.firstSeenAt.getTime()) < 5 * 60_000) return `${word} since tracking began ${fmtDateTime(m.firstSeenAt, tz)}`;
  return `${word} for ${duration(now.getTime() - m.stateSince.getTime())}`;
}
