// The dashboard's "Today" view for a set of machines: sales so far against yesterday and last month, machines online,
// the two-week trend, best sellers, open alerts and the latest orders.
import { prisma } from '@/lib/db';
import { byMachine, daily, machineList, products, summary } from '@/lib/server/analytics';
import { badScope, image, json, machineScope, money, serviceAuth } from '@/lib/server/htd';
import { loadSettings } from '@/lib/server/settings';
import { health, machineStock } from '@/lib/server/stock';
import { TYPE_LABEL } from '@/lib/server/alerts';
import { STATUS_LABEL } from '@/lib/haha/types';
import { addDays, startOfDay, ymdIn } from '@/lib/time';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();
  const global = url.searchParams.get('global') === '1';

  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = new Date();
  const today = ymdIn(now, tz);
  const todayAt = startOfDay(today, tz);
  const yAt = startOfDay(addDays(today, -1), tz);
  const elapsed = now.getTime() - todayAt.getTime();
  const monthAt = startOfDay(`${today.slice(0, 7)}-01`, tz);
  const prevMonthFirst = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
  const prevMonthAt = startOfDay(prevMonthFirst, tz);
  const prevMonthSameDay = startOfDay(addDays(prevMonthFirst, Number(today.slice(8, 10)) - 1), tz);
  const trend = { from: addDays(today, -13), to: today, fromAt: startOfDay(addDays(today, -13), tz), toAt: startOfDay(addDays(today, 1), tz) };

  const [list, raw, tSum, ySum, mSum, pmSum, todayBy, series, top, alerts, recent, stock, lastSales, lastSync] = await Promise.all([
    machineList(),
    prisma.machine.findMany({ where: { removed: false, id: { in: scope } } }),
    summary(todayAt, now, scope),
    summary(yAt, new Date(yAt.getTime() + elapsed), scope),
    summary(monthAt, now, scope),
    summary(prevMonthAt, new Date(prevMonthSameDay.getTime() + elapsed), scope),
    byMachine(todayAt, now, scope),
    daily(trend, tz, scope),
    products(startOfDay(addDays(today, -6), tz), now, scope, 8),
    prisma.alert.findMany({
      where: { resolvedAt: null, OR: [{ machineId: { in: scope } }, ...(global ? [{ machineId: null }] : [])] },
      orderBy: [{ severity: 'asc' }, { openedAt: 'desc' }],
      take: 6,
    }),
    prisma.sale.findMany({ where: { machineId: { in: scope } }, orderBy: { saleAt: 'desc' }, take: 8, include: { items: { select: { productName: true, quantity: true } } } }),
    machineStock(settings.rules.defaultPar, settings.coverDays, scope),
    prisma.sale.groupBy({ by: ['machineId'], where: { machineId: { in: scope }, status: { in: ['PAID', 'PARTIALLY_PAID', 'PUSH_SUCCESS'] } }, _max: { saleAt: true } }),
    prisma.syncRun.findFirst({ where: { ok: true }, orderBy: { finishedAt: 'desc' }, select: { finishedAt: true } }),
  ]);

  const byId = new Map(raw.map((m) => [m.id, m]));
  const nameOf = new Map(list.map((m) => [m.id, m.name]));
  const last = new Map(lastSales.map((r) => [r.machineId, r._max.saleAt]));

  return json({
    timeZone: tz,
    companyName: settings.companyName,
    lastSyncAt: lastSync?.finishedAt ?? null,
    today: tSum,
    yesterdaySoFar: ySum,
    month: mSum,
    prevMonthSoFar: pmSum,
    machines: list
      .filter((m) => byId.has(m.id))
      .map((m) => {
        const r = byId.get(m.id)!;
        const t = todayBy.get(m.id);
        return {
          id: m.id,
          name: m.name,
          location: r.location,
          isOnline: r.isOnline,
          stateSince: r.stateSince,
          firstSeenAt: r.firstSeenAt,
          todayRevenue: t?.revenue ?? 0,
          todayOrders: t?.orders ?? 0,
          lastSaleAt: last.get(m.id) ?? null,
          stock: health(stock.get(m.id) ?? []),
        };
      }),
    trend: series.days.map((day) => ({ day, revenue: series.rows.filter((r) => r.day === day).reduce((a, r) => a + r.revenue, 0) })),
    topProducts: top.map((p) => ({ name: p.name, image: image(p.image), units: p.units, revenue: p.revenue })),
    alerts: alerts.map((a) => ({ id: a.id, type: a.type, typeLabel: TYPE_LABEL[a.type as keyof typeof TYPE_LABEL] ?? a.type, severity: a.severity, machineId: a.machineId, machineName: a.machineId ? (nameOf.get(a.machineId) ?? a.machineId) : null, title: a.title, openedAt: a.openedAt })),
    recent: recent.map((s) => ({
      id: s.id,
      machineId: s.machineId,
      machineName: nameOf.get(s.machineId) ?? s.machineId,
      saleAt: s.saleAt,
      status: s.status,
      statusLabel: STATUS_LABEL[s.status] ?? s.status,
      total: money(s.total) - money(s.refunded),
      items: s.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.productName}`).join(', '),
    })),
  });
}
