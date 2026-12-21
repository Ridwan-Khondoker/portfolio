// The dashboard's data, one function per screen, for a set of machines. The Vending page calls these directly; the
// Happy To Deliver backend gets the same shapes over HTTP from /api/htd/* (scoped to the machines in its buildings).
// Shapes follow the vending page clone kit's contract (its fakeVendingApi), so both dashboards read the same fields.
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { RANGES, bucketDays, byHour, byMachine, byWeekday, daily, exceptions, machineList, parseRange, products, summary } from './analytics';
import { TYPE_LABEL } from './alerts';
import { image, money } from './htd';
import { STATUS_FILTERS, orderTotals, orderWhere, parseOrderFilters } from './orders';
import type { SearchParams } from './params';
import { loadSettings } from './settings';
import { health, lastRestocks, machineSlots, machineStock, soldSince, type ShelfSlot, type StockItem } from './stock';
import { uptime } from './uptime';
import { DEVICE_TYPE_LABEL, STATUS_LABEL } from '@/lib/haha/types';
import { addDays, startOfDay, ymdIn } from '@/lib/time';

const PAID = ['PAID', 'PARTIALLY_PAID', 'PUSH_SUCCESS'];
const typeLabel = (t: string) => TYPE_LABEL[t as keyof typeof TYPE_LABEL] ?? t;
const itemsText = (items: { productName: string; quantity: number }[]) => items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.productName}`).join(', ');
const withImages = (items: StockItem[]) => items.map((i) => ({ ...i, image: image(i.image) }));
const slotsWithImages = (slots: ShelfSlot[]) => slots.map((s) => ({ ...s, image: image(s.image) }));

/** Every machine, removed ones included (HTD admins link machines to buildings from this list). */
export async function catalogView() {
  const [{ timeZone, companyName }, machines] = await Promise.all([loadSettings(), prisma.machine.findMany({ orderBy: { id: 'asc' } })]);
  return {
    timeZone,
    companyName,
    machines: machines.map((m) => ({ id: m.id, name: m.displayName || m.name, hahaName: m.name, location: m.location, isOnline: m.isOnline, removed: m.removed })),
  };
}

/** "Today": sales so far against yesterday and last month, machines, the two-week trend, best sellers, alerts, latest orders. */
/**
 * Today: the day so far, this month, the 14-day trend, every machine, alerts, best sellers and the latest orders.
 * With `cooler` (a machine id, or null for the first machine) it also returns that machine's cooler: its shelves and
 * what's on them, for the 3D machine on the Vending page. The HTD API leaves it out.
 */
export async function overviewView(scope: string[], global: boolean, cooler: string | null | false = false) {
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
    prisma.sale.groupBy({ by: ['machineId'], where: { machineId: { in: scope }, status: { in: PAID } }, _max: { saleAt: true } }),
    prisma.syncRun.findFirst({ where: { ok: true }, orderBy: { finishedAt: 'desc' }, select: { finishedAt: true } }),
  ]);

  const byId = new Map(raw.map((m) => [m.id, m]));
  const nameOf = new Map(list.map((m) => [m.id, m.name]));
  const last = new Map(lastSales.map((r) => [r.machineId, r._max.saleAt]));
  const shown = list.filter((m) => byId.has(m.id));
  const coolerId = cooler === false ? null : (shown.find((m) => m.id === cooler) ?? shown[0])?.id ?? null;
  const coolerSlots = coolerId ? ((await machineSlots(coolerId)).get(coolerId) ?? []) : [];

  return {
    timeZone: tz,
    companyName: settings.companyName,
    lastSyncAt: lastSync?.finishedAt ?? null,
    today: tSum,
    yesterdaySoFar: ySum,
    month: mSum,
    prevMonthSoFar: pmSum,
    machines: shown.map((m) => {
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
    cooler: coolerId ? { machineId: coolerId, items: withImages(stock.get(coolerId) ?? []), slots: slotsWithImages(coolerSlots) } : null,
    trend: series.days.map((day) => {
      const rows = series.rows.filter((r) => r.day === day);
      return { day, revenue: rows.reduce((a, r) => a + r.revenue, 0), orders: rows.reduce((a, r) => a + r.orders, 0) };
    }),
    topProducts: top.map((p) => ({ name: p.name, image: image(p.image), units: p.units, revenue: p.revenue })),
    alerts: alerts.map((a) => ({ id: a.id, type: a.type, typeLabel: typeLabel(a.type), severity: a.severity, machineId: a.machineId, machineName: a.machineId ? (nameOf.get(a.machineId) ?? a.machineId) : null, title: a.title, openedAt: a.openedAt })),
    recent: recent.map((s) => ({
      id: s.id,
      machineId: s.machineId,
      machineName: nameOf.get(s.machineId) ?? s.machineId,
      saleAt: s.saleAt,
      status: s.status,
      statusLabel: STATUS_LABEL[s.status] ?? s.status,
      total: money(s.total) - money(s.refunded),
      items: itemsText(s.items),
    })),
  };
}

/** Machines with today / 7-day / 30-day sales, stock health, and the last sale and restock. */
export async function machinesView(scope: string[]) {
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = new Date();
  const today = ymdIn(now, tz);
  const [list, raw, t, w, m, stock, restocks, lastSales] = await Promise.all([
    machineList(true),
    prisma.machine.findMany({ where: { id: { in: scope } } }),
    byMachine(startOfDay(today, tz), now, scope),
    byMachine(startOfDay(addDays(today, -6), tz), now, scope),
    byMachine(startOfDay(addDays(today, -29), tz), now, scope),
    machineStock(settings.rules.defaultPar, settings.coverDays, scope),
    lastRestocks(),
    prisma.sale.groupBy({ by: ['machineId'], where: { machineId: { in: scope }, status: { in: PAID } }, _max: { saleAt: true } }),
  ]);
  const byId = new Map(raw.map((x) => [x.id, x]));
  const last = new Map(lastSales.map((r) => [r.machineId, r._max.saleAt]));
  const rows = list
    .filter((x) => byId.has(x.id))
    .sort((a, b) => Number(a.removed) - Number(b.removed))
    .map((x) => {
      const r = byId.get(x.id)!;
      const rs = restocks.get(x.id);
      return {
        id: x.id,
        name: x.name,
        location: r.location,
        deviceType: r.deviceType ? (DEVICE_TYPE_LABEL[r.deviceType] ?? r.deviceType) : null,
        removed: x.removed,
        isOnline: r.isOnline,
        stateSince: r.stateSince,
        firstSeenAt: r.firstSeenAt,
        sales: { today: t.get(x.id) ?? null, week: w.get(x.id) ?? null, month: m.get(x.id) ?? null },
        stock: health(stock.get(x.id) ?? []),
        lastRestock: rs ? { at: rs.at, source: rs.source, by: rs.by } : null,
        lastSaleAt: last.get(x.id) ?? null,
      };
    });
  return { timeZone: tz, restockDays: settings.rules.restockDays, machines: rows };
}

/** One machine: sales, uptime, the cooler (slots and stock), what to bring, and its history. Null when not in scope. */
export async function machineView(id: string, scope: string[]) {
  if (!scope.includes(id)) return null;
  const m = await prisma.machine.findUnique({ where: { id } });
  if (!m) return null;

  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = new Date();
  const today = ymdIn(now, tz);
  const d30 = { from: addDays(today, -29), to: today, fromAt: startOfDay(addDays(today, -29), tz), toAt: startOfDay(addDays(today, 1), tz) };
  const restock = (await lastRestocks()).get(id);
  const pickSince = restock?.at ?? startOfDay(addDays(today, -6), tz);

  const [list, tSum, wSum, mSum, up7, up30, series, hours, top, recent, stockMap, slotMap, picks, visits, hahaOps, events, alerts] = await Promise.all([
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
    machineSlots(id),
    soldSince(id, pickSince),
    prisma.restockVisit.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 10 }),
    prisma.restockRecord.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 10 }),
    prisma.machineEvent.findMany({ where: { machineId: id }, orderBy: { at: 'desc' }, take: 12 }),
    prisma.alert.findMany({ where: { machineId: id, resolvedAt: null }, orderBy: [{ severity: 'asc' }, { openedAt: 'desc' }] }),
  ]);

  const history = [
    ...visits.map((v) => ({ at: v.at, what: v.note?.startsWith('Shelf recount') ? v.note : 'Restocked', source: 'Vending app', who: v.userEmail, note: v.note?.startsWith('Shelf recount') ? null : v.note })),
    ...hahaOps.map((o) => ({ at: o.at, what: o.opLabel, source: 'Haha app', who: o.operatorName || o.operatorEmail, note: null as string | null })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 10);

  return {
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
    stock: withImages(stockMap.get(id) ?? []),
    slots: slotsWithImages(slotMap.get(id) ?? []),
    pickList: { since: pickSince, sinceRestock: !!restock, lines: picks.map((p) => ({ ...p, image: image(p.image) })) },
    lastRestock: restock ?? null,
    history,
    events: events.map((e) => ({ online: e.online, at: e.at })),
    alerts: alerts.map((a) => ({ id: a.id, type: a.type, typeLabel: typeLabel(a.type), severity: a.severity, title: a.title, detail: a.detail, openedAt: a.openedAt })),
    recent: recent.map((s) => ({
      id: s.id,
      saleAt: s.saleAt,
      status: s.status,
      statusLabel: STATUS_LABEL[s.status] ?? s.status,
      total: money(s.total) - money(s.refunded),
      items: itemsText(s.items),
    })),
  };
}

/** Sales analytics over a range (?range=today|7d|30d|90d|ytd|all or ?from=&to=, local dates). */
export async function salesView(scope: string[], params: SearchParams) {
  const { timeZone: tz } = await loadSettings();
  const range = await parseRange(params, tz, '30d');
  const now = new Date();
  const toAt = range.toAt < now ? range.toAt : now;
  const [cur, prev, series, hours, weekdays, top, machines, list, problems] = await Promise.all([
    summary(range.fromAt, toAt, scope),
    summary(range.prevFromAt, range.prevToAt, scope),
    daily(range, tz, scope),
    byHour(range.fromAt, toAt, tz, scope),
    byWeekday(range.fromAt, toAt, tz, scope),
    products(range.fromAt, toAt, scope, 50),
    byMachine(range.fromAt, toAt, scope),
    machineList(true),
    exceptions(range.fromAt, toAt, scope),
  ]);

  const bucket = bucketDays(series.days);
  const buckets = new Map<string, { label: string; revenue: number; orders: number }>();
  for (const d of series.days) {
    const k = bucket.key(d);
    if (!buckets.has(k)) buckets.set(k, { label: bucket.label(k), revenue: 0, orders: 0 });
  }
  for (const r of series.rows) {
    const b = buckets.get(bucket.key(r.day));
    if (b) {
      b.revenue += r.revenue;
      b.orders += r.orders;
    }
  }

  return {
    timeZone: tz,
    ranges: RANGES,
    range: { key: range.key, from: range.from, to: range.to, days: range.days, label: range.label },
    summary: cur,
    previous: prev,
    series: { unit: bucket.unit, points: [...buckets.values()] },
    byHour: hours,
    byWeekday: weekdays,
    products: top.map((p) => ({ ...p, image: image(p.image) })),
    machines: list
      .filter((m) => scope.includes(m.id))
      .map((m) => ({ id: m.id, name: m.name, removed: m.removed, revenue: machines.get(m.id)?.revenue ?? 0, orders: machines.get(m.id)?.orders ?? 0, units: machines.get(m.id)?.units ?? 0 }))
      .sort((a, b) => b.revenue - a.revenue),
    exceptions: problems.map((p) => ({ ...p, label: STATUS_LABEL[p.status] ?? p.status })),
  };
}

const PER_PAGE = 50;

/** Orders, newest first, 50 a page: range, status (paid / problems / all), search, and ?machine= within the scope. */
export async function ordersView(scope: string[], params: SearchParams) {
  const { timeZone: tz } = await loadSettings();
  const f = await parseOrderFilters(params, tz);
  const machine = f.machine && scope.includes(f.machine) ? f.machine : undefined;
  const where: Prisma.SaleWhereInput = { ...orderWhere({ ...f, machine: undefined }), machineId: machine ?? { in: scope } };
  const raw = Array.isArray(params.page) ? params.page[0] : params.page;
  const page = Math.max(1, Math.min(1000, Number.parseInt(raw || '1', 10) || 1));

  const [totals, sales, list] = await Promise.all([
    orderTotals(where),
    prisma.sale.findMany({ where, orderBy: { saleAt: 'desc' }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { items: { orderBy: { line: 'asc' } } } }),
    machineList(true),
  ]);
  const nameOf = new Map(list.map((m) => [m.id, m.name]));

  return {
    timeZone: tz,
    range: { key: f.range.key, from: f.range.from, to: f.range.to, label: f.range.label },
    filters: { status: f.status, q: f.q, machine: machine ?? null, statuses: STATUS_FILTERS },
    totals,
    page,
    perPage: PER_PAGE,
    pages: Math.max(1, Math.ceil(totals.orders / PER_PAGE)),
    orders: sales.map((s) => ({
      id: s.id,
      machineId: s.machineId,
      machineName: nameOf.get(s.machineId) ?? s.machineId,
      saleAt: s.saleAt,
      status: s.status,
      statusLabel: STATUS_LABEL[s.status] ?? s.status,
      tender: s.tender,
      units: s.units,
      total: money(s.total),
      tax: money(s.tax),
      refunded: money(s.refunded),
      items: s.items.map((i) => ({ name: i.productName, quantity: i.quantity, subTotal: money(i.subTotal), isRefund: i.isRefund })),
    })),
  };
}

/** Stock: each machine's products, shelves, what to bring and last restock, plus the restock log. */
export async function stockView(scope: string[]) {
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = Date.now();
  const weekAgo = startOfDay(addDays(ymdIn(new Date(), tz), -6), tz);
  const [list, stock, slots, restocks, visits, ops] = await Promise.all([
    machineList(true),
    machineStock(settings.rules.defaultPar, settings.coverDays, scope),
    machineSlots(scope),
    lastRestocks(),
    prisma.restockVisit.findMany({ where: { machineId: { in: scope } }, orderBy: { at: 'desc' }, take: 200 }),
    prisma.restockRecord.findMany({ where: { machineId: { in: scope } }, orderBy: { at: 'desc' }, take: 200 }),
  ]);
  const active = list.filter((m) => !m.removed && scope.includes(m.id));
  const nameOf = new Map(list.map((m) => [m.id, m.name]));

  const machines = await Promise.all(
    active.map(async (m) => {
      const rs = restocks.get(m.id) ?? null;
      const items = stock.get(m.id) ?? [];
      const days = rs ? Math.floor((now - rs.at.getTime()) / 86400_000) : null;
      return {
        id: m.id,
        name: m.name,
        isOnline: m.isOnline,
        health: health(items),
        lastRestock: rs,
        daysSinceRestock: days,
        restockDue: days !== null && settings.rules.restockDays > 0 && days >= settings.rules.restockDays,
        pickList: { since: rs?.at ?? weekAgo, sinceRestock: !!rs, lines: (await soldSince(m.id, rs?.at ?? weekAgo)).map((p) => ({ ...p, image: image(p.image) })) },
        items: withImages(items),
        slots: slotsWithImages(slots.get(m.id) ?? []),
      };
    }),
  );

  const log = [
    ...visits.map((v) => ({ at: v.at, machineId: v.machineId, what: v.note?.startsWith('Shelf recount') ? v.note : 'Restocked', source: 'Vending app', who: v.userEmail, note: v.note?.startsWith('Shelf recount') ? null : v.note })),
    ...ops.map((o) => ({ at: o.at, machineId: o.machineId, what: o.opLabel, source: 'Haha app', who: o.operatorName || o.operatorEmail, note: null as string | null })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 200)
    .map((r) => ({ ...r, machineName: nameOf.get(r.machineId) ?? r.machineId }));

  return { timeZone: tz, rules: { defaultPar: settings.rules.defaultPar, restockDays: settings.rules.restockDays, coverDays: settings.coverDays }, machines, log };
}

type AlertItem = { name: string; stock: number; par?: number };

/** Alerts: everything open and the last 100 resolved. `global` adds the fleet-wide ones (the Haha sync failing). */
export async function alertsView(scope: string[], global: boolean) {
  const where = { OR: [{ machineId: { in: scope } }, ...(global ? [{ machineId: null }] : [])] };
  const settings = await loadSettings();
  const [open, resolved, list] = await Promise.all([
    prisma.alert.findMany({ where: { ...where, resolvedAt: null }, orderBy: [{ severity: 'asc' }, { openedAt: 'desc' }] }),
    prisma.alert.findMany({ where: { ...where, resolvedAt: { not: null } }, orderBy: { resolvedAt: 'desc' }, take: 100 }),
    machineList(true),
  ]);
  const nameOf = new Map(list.map((m) => [m.id, m.name]));
  const shape = (a: (typeof open)[number]) => ({
    id: a.id,
    type: a.type,
    typeLabel: typeLabel(a.type),
    severity: a.severity,
    machineId: a.machineId,
    machineName: a.machineId ? (nameOf.get(a.machineId) ?? a.machineId) : null,
    title: a.title,
    detail: a.detail,
    items: (((a.data as { items?: AlertItem[] } | null)?.items ?? []) as AlertItem[]).slice(0, 40).map((i) => ({ name: i.name, stock: i.stock, par: i.par ?? null })),
    openedAt: a.openedAt,
    lastSeenAt: a.lastSeenAt,
    resolvedAt: a.resolvedAt,
    acknowledgedAt: a.acknowledgedAt,
    acknowledgedBy: a.acknowledgedBy,
  });
  return { timeZone: settings.timeZone, rules: settings.rules, open: open.map(shape), resolved: resolved.map(shape) };
}

export type OverviewData = Awaited<ReturnType<typeof overviewView>>;
export type MachinesData = Awaited<ReturnType<typeof machinesView>>;
export type MachineData = NonNullable<Awaited<ReturnType<typeof machineView>>>;
export type SalesData = Awaited<ReturnType<typeof salesView>>;
export type OrdersData = Awaited<ReturnType<typeof ordersView>>;
export type StockData = Awaited<ReturnType<typeof stockView>>;
export type AlertsData = Awaited<ReturnType<typeof alertsView>>;
