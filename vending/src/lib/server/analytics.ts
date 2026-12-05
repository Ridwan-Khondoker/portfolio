// Sales analytics over the synced data. Revenue = what customers paid (tax included) minus refunds, for orders that
// were paid. "Net" leaves out sales tax; margin = net minus product cost (the cost set in Haha today, so it's an
// estimate for older sales and leaves out products without a cost).
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { NEUTRAL, SERIES } from '@/lib/palette';
import { addDays, daysBetween, fmtDay, isYmd, startOfDay, ymdIn } from '@/lib/time';
import { sp, type SearchParams } from './params';
import { machineFilter, type MachineScope } from './scope';

const PAID = Prisma.sql`('PAID','PARTIALLY_PAID','PUSH_SUCCESS')`;
// A cost above the selling price is almost always a data-entry slip in Haha (a case cost, or 95 for 0.95), so it is
// left out of margin figures and flagged on the Products page instead.
const VALID_COST = Prisma.sql`p."cost" IS NOT NULL AND p."cost" > 0 AND (p."price" IS NULL OR p."cost" <= p."price")`;

/** Products whose Haha cost is above their price (excluded from margins until fixed in Haha). */
export async function suspectCosts(): Promise<{ id: string; name: string; price: number; cost: number }[]> {
  return prisma.$queryRaw`SELECT "id", "name", "price"::float AS price, "cost"::float AS cost FROM "Product" WHERE "cost" > "price" AND "price" > 0 ORDER BY "name"`;
}

// ---------------------------------------------------------------- ranges

export type Range = { key: string; from: string; to: string; fromAt: Date; toAt: Date; days: number; label: string; prevFromAt: Date; prevToAt: Date };

export const RANGES: { key: string; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'ytd', label: 'Year to date' },
  { key: 'all', label: 'All time' },
];

/** ?range=7d|30d|… or ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive), in the merchant's time zone. */
export async function parseRange(params: SearchParams, tz: string, fallback = '30d'): Promise<Range> {
  const today = ymdIn(new Date(), tz);
  const f = sp(params, 'from');
  const t = sp(params, 'to');
  let key = sp(params, 'range') || fallback;
  let from: string;
  let to = today;
  if (isYmd(f) && isYmd(t) && f <= t) {
    key = 'custom';
    from = f;
    to = t > today ? today : t;
  } else if (key === 'today') from = today;
  else if (key === '7d') from = addDays(today, -6);
  else if (key === '90d') from = addDays(today, -89);
  else if (key === 'ytd') from = `${today.slice(0, 4)}-01-01`;
  else if (key === 'all') {
    const first = await prisma.sale.findFirst({ orderBy: { saleAt: 'asc' }, select: { saleAt: true } });
    from = first ? ymdIn(first.saleAt, tz) : today;
  } else {
    key = '30d';
    from = addDays(today, -29);
  }
  const days = daysBetween(from, to) + 1;
  const fromAt = startOfDay(from, tz);
  const toAt = startOfDay(addDays(to, 1), tz);
  const label = key === 'custom' ? `${fmtDay(from)} – ${fmtDay(to, { month: 'short', day: 'numeric', year: 'numeric' })}` : (RANGES.find((r) => r.key === key)?.label ?? '');
  return { key, from, to, fromAt, toAt, days, label, prevFromAt: startOfDay(addDays(from, -days), tz), prevToAt: fromAt };
}

// ---------------------------------------------------------------- machines & colours

export type MachineLite = { id: string; name: string; color: string; removed: boolean; isOnline: boolean };

/** Machines in a stable order with their fixed colour slot (alphabetical by Haha id, so a rename never repaints). */
export async function machineList(includeRemoved = false): Promise<MachineLite[]> {
  const ms = await prisma.machine.findMany({ where: includeRemoved ? {} : { removed: false }, orderBy: { id: 'asc' } });
  let slot = 0;
  return ms.map((m) => ({ id: m.id, name: m.displayName || m.name, removed: m.removed, isOnline: m.isOnline, color: !m.removed && slot < SERIES.length ? SERIES[slot++]! : NEUTRAL }));
}

// ---------------------------------------------------------------- figures

export type Summary = { revenue: number; net: number; tax: number; orders: number; units: number; refunds: number; avgOrder: number; cost: number; costedNet: number; margin: number | null };

export async function summary(fromAt: Date, toAt: Date, machineId?: MachineScope): Promise<Summary> {
  const [s] = await prisma.$queryRaw<{ revenue: number; tax: number; orders: number; units: number; refunds: number }[]>`
    SELECT COALESCE(SUM("total" - "refunded"), 0)::float AS revenue, COALESCE(SUM("tax"), 0)::float AS tax, COUNT(*)::int AS orders,
           COALESCE(SUM("units"), 0)::int AS units, COALESCE(SUM("refunded"), 0)::float AS refunds
    FROM "Sale" WHERE "saleAt" >= ${fromAt} AND "saleAt" < ${toAt} AND "status" IN ${PAID} ${machineFilter(machineId)}`;
  const [c] = await prisma.$queryRaw<{ cost: number; costed_net: number }[]>`
    SELECT COALESCE(SUM(i."quantity" * p."cost"), 0)::float AS cost, COALESCE(SUM(i."subTotal" - i."tax"), 0)::float AS costed_net
    FROM "SaleItem" i JOIN "Product" p ON p."id" = i."productId" AND ${VALID_COST}
    WHERE i."saleAt" >= ${fromAt} AND i."saleAt" < ${toAt} AND i."paid" = true AND i."isRefund" = false ${machineFilter(machineId, Prisma.sql`i."machineId"`)}`;
  const r = s!;
  const net = r.revenue - r.tax;
  return {
    ...r,
    net,
    avgOrder: r.orders ? r.revenue / r.orders : 0,
    cost: c!.cost,
    costedNet: c!.costed_net,
    margin: c!.costed_net > 0 ? (c!.costed_net - c!.cost) / c!.costed_net : null,
  };
}

export type DayRow = { day: string; machineId: string; revenue: number; orders: number; units: number };

/** Paid revenue per local day and machine, with every day in the range present (zeros included). */
export async function daily(range: { from: string; to: string; fromAt: Date; toAt: Date }, tz: string, machineId?: MachineScope): Promise<{ days: string[]; rows: DayRow[] }> {
  const rows = await prisma.$queryRaw<DayRow[]>`
    SELECT to_char((("saleAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::date, 'YYYY-MM-DD') AS day, "machineId",
           SUM("total" - "refunded")::float AS revenue, COUNT(*)::int AS orders, SUM("units")::int AS units
    FROM "Sale" WHERE "saleAt" >= ${range.fromAt} AND "saleAt" < ${range.toAt} AND "status" IN ${PAID} ${machineFilter(machineId)}
    GROUP BY 1, 2 ORDER BY 1`;
  const days: string[] = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) days.push(d);
  return { days, rows };
}

/** Collapse a long daily range into weeks (Mon-start) or months so bars stay readable. */
export function bucketDays(days: string[]): { key: (d: string) => string; label: (k: string) => string; unit: 'day' | 'week' | 'month' } {
  if (days.length <= 45) return { key: (d) => d, label: (k) => fmtDay(k), unit: 'day' };
  if (days.length <= 200) {
    const monday = (d: string) => {
      const wd = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
      return addDays(d, -wd);
    };
    return { key: monday, label: (k) => `Wk of ${fmtDay(k)}`, unit: 'week' };
  }
  return { key: (d) => d.slice(0, 7), label: (k) => fmtDay(`${k}-01`, { month: 'short', year: '2-digit' }), unit: 'month' };
}

export async function byHour(fromAt: Date, toAt: Date, tz: string, machineId?: MachineScope): Promise<{ hour: number; orders: number; revenue: number }[]> {
  const rows = await prisma.$queryRaw<{ hour: number; orders: number; revenue: number }[]>`
    SELECT EXTRACT(HOUR FROM (("saleAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}))::int AS hour, COUNT(*)::int AS orders, SUM("total" - "refunded")::float AS revenue
    FROM "Sale" WHERE "saleAt" >= ${fromAt} AND "saleAt" < ${toAt} AND "status" IN ${PAID} ${machineFilter(machineId)} GROUP BY 1`;
  return Array.from({ length: 24 }, (_, h) => rows.find((r) => r.hour === h) ?? { hour: h, orders: 0, revenue: 0 });
}

export async function byWeekday(fromAt: Date, toAt: Date, tz: string, machineId?: MachineScope): Promise<{ dow: number; orders: number; revenue: number }[]> {
  // ISO day of week: 1 = Monday … 7 = Sunday.
  const rows = await prisma.$queryRaw<{ dow: number; orders: number; revenue: number }[]>`
    SELECT EXTRACT(ISODOW FROM (("saleAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}))::int AS dow, COUNT(*)::int AS orders, SUM("total" - "refunded")::float AS revenue
    FROM "Sale" WHERE "saleAt" >= ${fromAt} AND "saleAt" < ${toAt} AND "status" IN ${PAID} ${machineFilter(machineId)} GROUP BY 1`;
  return Array.from({ length: 7 }, (_, i) => rows.find((r) => r.dow === i + 1) ?? { dow: i + 1, orders: 0, revenue: 0 });
}

export type ProductRow = { productId: string | null; name: string; image: string | null; units: number; revenue: number; net: number; cost: number | null; orders: number; machines: number };

export async function products(fromAt: Date, toAt: Date, machineId?: MachineScope, limit = 500): Promise<ProductRow[]> {
  return prisma.$queryRaw<ProductRow[]>`
    SELECT i."productId", COALESCE(p."name", MAX(i."productName")) AS name, p."image", SUM(i."quantity")::int AS units,
           SUM(i."subTotal")::float AS revenue, SUM(i."subTotal" - i."tax")::float AS net,
           CASE WHEN ${VALID_COST} THEN SUM(i."quantity" * p."cost")::float ELSE NULL END AS cost,
           COUNT(DISTINCT i."saleId")::int AS orders, COUNT(DISTINCT i."machineId")::int AS machines
    FROM "SaleItem" i LEFT JOIN "Product" p ON p."id" = i."productId"
    WHERE i."saleAt" >= ${fromAt} AND i."saleAt" < ${toAt} AND i."paid" = true AND i."isRefund" = false ${machineFilter(machineId, Prisma.sql`i."machineId"`)}
    GROUP BY i."productId", p."name", p."image", p."cost", p."price"
    ORDER BY revenue DESC, units DESC LIMIT ${limit}`;
}

export async function byMachine(fromAt: Date, toAt: Date, machineId?: MachineScope): Promise<Map<string, { revenue: number; orders: number; units: number }>> {
  const rows = await prisma.$queryRaw<{ machineId: string; revenue: number; orders: number; units: number }[]>`
    SELECT "machineId", SUM("total" - "refunded")::float AS revenue, COUNT(*)::int AS orders, SUM("units")::int AS units
    FROM "Sale" WHERE "saleAt" >= ${fromAt} AND "saleAt" < ${toAt} AND "status" IN ${PAID} ${machineFilter(machineId)} GROUP BY 1`;
  return new Map(rows.map((r) => [r.machineId, r]));
}

/** Orders that didn't turn into money (door opened and nothing taken, unpaid, payment failed). */
export async function exceptions(fromAt: Date, toAt: Date, machineId?: MachineScope): Promise<{ status: string; orders: number; amount: number }[]> {
  return prisma.$queryRaw<{ status: string; orders: number; amount: number }[]>`
    SELECT "status", COUNT(*)::int AS orders, COALESCE(SUM("total"), 0)::float AS amount
    FROM "Sale" WHERE "saleAt" >= ${fromAt} AND "saleAt" < ${toAt} AND "status" NOT IN ${PAID} ${machineFilter(machineId)} GROUP BY 1 ORDER BY 2 DESC`;
}
