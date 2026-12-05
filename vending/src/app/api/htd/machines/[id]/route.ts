// One machine: sales, uptime, stock by product, what to bring on the next visit, and its recent history.
import { prisma } from '@/lib/db';
import { byHour, daily, machineList, products, summary } from '@/lib/server/analytics';
import { badScope, image, json, machineScope, money, serviceAuth } from '@/lib/server/htd';
import { loadSettings } from '@/lib/server/settings';
import { lastRestocks, machineStock, soldSince } from '@/lib/server/stock';
import { uptime } from '@/lib/server/uptime';
import { TYPE_LABEL } from '@/lib/server/alerts';
import { DEVICE_TYPE_LABEL, STATUS_LABEL } from '@/lib/haha/types';
import { addDays, startOfDay, ymdIn } from '@/lib/time';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const scope = machineScope(new URL(req.url));
  if (!scope) return badScope();
  const id = decodeURIComponent((await params).id);
  if (!scope.includes(id)) return json({ error: 'Not found' }, 404);
  const m = await prisma.machine.findUnique({ where: { id } });
  if (!m) return json({ error: 'Not found' }, 404);

  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = new Date();
  const today = ymdIn(now, tz);
  const d30 = { from: addDays(today, -29), to: today, fromAt: startOfDay(addDays(today, -29), tz), toAt: startOfDay(addDays(today, 1), tz) };
  const restock = (await lastRestocks()).get(id);
  const pickSince = restock?.at ?? startOfDay(addDays(today, -6), tz);

  const [list, tSum, wSum, mSum, up7, up30, series, hours, top, recent, stockMap, picks, visits, hahaOps, events, alerts] = await Promise.all([
    machineList(true),
    summary(startOfDay(today, tz), now, id),
    summary(startOfDay(addDays(today, -6), tz), now, id),
    summary(d30.fromAt, now, id),
    uptime(id, new Date(now.getTime() - 7 * 86400_000), now),
    uptime(id, new Date(now.getTime() - 30 * 86400_000), now),
    daily(d30, tz, id),
    byHour(d30.fromAt, now, tz, id),
    products(d30.fromAt, now, id, 10),
    prisma.sale.findMany({ where: { machineId: id }, orderBy: { saleAt: 'desc' }, take: 15, include: { items: { select: { productName: true, quantity: true } } } }),
    machineStock(settings.rules.defaultPar, settings.coverDays, id),
    soldSince(id, pickSince),
    prisma.restockVisit.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 10 }),
    prisma.restockRecord.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 10 }),
    prisma.machineEvent.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 12 }),
    prisma.alert.findMany({ where: { machineId: id, resolvedAt: null }, orderBy: [{ severity: 'asc' }, { openedAt: 'desc' }] }),
  ]);

  const history = [
    ...visits.map((v) => ({ at: v.at, what: 'Restocked', source: 'Vending app', who: v.userEmail, note: v.note })),
    ...hahaOps.map((o) => ({ at: o.at, what: o.opLabel, source: 'Haha app', who: o.operatorName || o.operatorEmail, note: null as string | null })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 10);

  return json({
    timeZone: tz,
    machine: {
      id: m.id,
      name: list.find((x) => x.id === id)?.name ?? m.displayName ?? m.name,
      hahaName: m.name,
      location: m.location,
      deviceType: m.deviceType ? (DEVICE_TYPE_LABEL[m.deviceType] ?? m.deviceType) : null,
      removed: m.removed,
      isOnline: m.isOnline,
      stateSince: m.stateSince,
      firstSeenAt: m.firstSeenAt,
      lastOnlineAt: m.lastOnlineAt,
      stockSyncedAt: m.stockSyncedAt,
      notes: m.notes,
    },
    sales: { today: tSum, week: wSum, month: mSum },
    uptime: { week: up7, month: up30 },
    daily: series.days.map((day) => {
      const r = series.rows.find((x) => x.day === day);
      return { day, revenue: r?.revenue ?? 0, orders: r?.orders ?? 0 };
    }),
    byHour: hours,
    topProducts: top.map((p) => ({ name: p.name, image: image(p.image), units: p.units, revenue: p.revenue })),
    stock: (stockMap.get(id) ?? []).map((s) => ({ ...s, image: image(s.image) })),
    pickList: { since: pickSince, sinceRestock: !!restock, lines: picks.map((p) => ({ ...p, image: image(p.image) })) },
    lastRestock: restock ?? null,
    history,
    events: events.map((e) => ({ online: e.online, at: e.at })),
    alerts: alerts.map((a) => ({ id: a.id, type: a.type, typeLabel: TYPE_LABEL[a.type as keyof typeof TYPE_LABEL] ?? a.type, severity: a.severity, title: a.title, detail: a.detail, openedAt: a.openedAt })),
    recent: recent.map((s) => ({
      id: s.id,
      saleAt: s.saleAt,
      status: s.status,
      statusLabel: STATUS_LABEL[s.status] ?? s.status,
      total: money(s.total) - money(s.refunded),
      items: s.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.productName}`).join(', '),
    })),
  });
}
