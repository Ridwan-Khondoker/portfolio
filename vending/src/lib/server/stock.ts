// Stock per machine and product (summed over the product's slots), with par levels, recent sales velocity and a
// suggested restock quantity. Haha's counts can be negative (sales against stock that was never recorded); we show
// them as they are, treat them as empty for restocking, and flag them for a recount. A shelf recount made here
// replaces Haha's count until Haha records a newer stock operation for that machine: stock = the count minus the paid
// units sold since it was taken.
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { machineFilter, type MachineScope } from './scope';

export type StockItem = {
  machineId: string;
  productId: string;
  name: string;
  image: string | null;
  price: number | null;
  stock: number;
  slots: number;
  par: number;
  /** Units sold per day over the last 14 days. */
  daily: number;
  /** Days until empty at that pace (null when it isn't selling or is already empty). */
  cover: number | null;
  /** Units to bring to cover `coverDays` of sales, and at least par + 1. */
  suggest: number;
  /** Where `stock` comes from: Haha's count, or a shelf recount made here (minus what sold since). */
  source: 'haha' | 'count';
  countedAt: Date | null;
  /** Haha's own count, whatever `source` says. */
  hahaStock: number;
};

export const VELOCITY_DAYS = 14;

export async function machineStock(defaultPar: number, coverDays = 7, machineId?: MachineScope): Promise<Map<string, StockItem[]>> {
  const rows = await prisma.$queryRaw<{ machineId: string; productId: string; name: string; image: string | null; price: number | null; par: number | null; stock: number; slots: number }[]>`
    SELECT s."machineId", s."productId", COALESCE(p."name", MAX(s."productName"), s."productId") AS name, p."image", p."price"::float AS price,
           p."parLevel" AS par, SUM(s."stock")::int AS stock, COUNT(*)::int AS slots
    FROM "Slot" s
    JOIN "Machine" m ON m."id" = s."machineId" AND m."removed" = false
    LEFT JOIN "Product" p ON p."id" = s."productId"
    WHERE s."productId" IS NOT NULL ${machineFilter(machineId, Prisma.sql`s."machineId"`)}
    GROUP BY s."machineId", s."productId", p."name", p."image", p."price", p."parLevel"`;
  const since = new Date(Date.now() - VELOCITY_DAYS * 86400_000);
  const sold = await prisma.$queryRaw<{ machineId: string; productId: string; units: number }[]>`
    SELECT "machineId", "productId", SUM("quantity")::int AS units FROM "SaleItem"
    WHERE "saleAt" >= ${since} AND "paid" = true AND "isRefund" = false AND "productId" IS NOT NULL
    ${machineFilter(machineId)}
    GROUP BY "machineId", "productId"`;
  const soldBy = new Map(sold.map((s) => [`${s.machineId}|${s.productId}`, s.units]));
  const countBy = await recounts(machineId);
  const out = new Map<string, StockItem[]>();
  for (const r of rows) {
    const par = r.par ?? defaultPar;
    const daily = (soldBy.get(`${r.machineId}|${r.productId}`) ?? 0) / VELOCITY_DAYS;
    const counted = countBy.get(`${r.machineId}|${r.productId}`);
    const stock = counted ? counted.count - counted.sold : r.stock;
    const onHand = Math.max(0, stock);
    const cover = daily > 0 && onHand > 0 ? onHand / daily : null;
    const target = Math.max(Math.ceil(daily * coverDays), par + 1);
    const item: StockItem = {
      machineId: r.machineId,
      productId: r.productId,
      name: r.name,
      image: r.image,
      price: r.price,
      stock,
      slots: r.slots,
      par,
      daily,
      cover,
      suggest: Math.max(0, target - onHand),
      source: counted ? 'count' : 'haha',
      countedAt: counted?.countedAt ?? null,
      hahaStock: r.stock,
    };
    const list = out.get(r.machineId) ?? [];
    list.push(item);
    out.set(r.machineId, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.stock - a.par - (b.stock - b.par) || b.daily - a.daily || a.name.localeCompare(b.name));
  return out;
}

/**
 * The latest shelf recount per machine and product that is still current (no Haha stock operation on that machine
 * since), with the paid units sold since it was taken.
 */
async function recounts(scope?: MachineScope): Promise<Map<string, { count: number; countedAt: Date; sold: number }>> {
  const rows = await prisma.$queryRaw<{ machineId: string; productId: string; count: number; countedAt: Date; sold: number }[]>`
    WITH latest AS (
      SELECT DISTINCT ON (c."machineId", c."productId") c."machineId", c."productId", c."count", c."countedAt"
      FROM "StockCount" c WHERE true ${machineFilter(scope, Prisma.sql`c."machineId"`)}
      ORDER BY c."machineId", c."productId", c."countedAt" DESC
    ), haha AS (
      SELECT "machineId", MAX("at") AS at FROM "RestockRecord" GROUP BY "machineId"
    )
    SELECT l."machineId", l."productId", l."count", l."countedAt",
      COALESCE((SELECT SUM(i."quantity") FROM "SaleItem" i
        WHERE i."machineId" = l."machineId" AND i."productId" = l."productId" AND i."saleAt" >= l."countedAt" AND i."paid" = true AND i."isRefund" = false), 0)::int AS sold
    FROM latest l LEFT JOIN haha h ON h."machineId" = l."machineId"
    WHERE h.at IS NULL OR l."countedAt" > h.at`;
  return new Map(rows.map((r) => [`${r.machineId}|${r.productId}`, r]));
}

export type ShelfSlot = { rack: string; row: number; col: number; productId: string | null; name: string | null; image: string | null };

/** Each machine's planogram, slot by slot, for drawing the cooler (images are Haha's paths; map them for display). */
export async function machineSlots(scope?: MachineScope): Promise<Map<string, ShelfSlot[]>> {
  const rows = await prisma.$queryRaw<(ShelfSlot & { machineId: string })[]>`
    SELECT s."machineId", s."rack", s."row", s."col", s."productId", COALESCE(p."name", s."productName") AS name, p."image"
    FROM "Slot" s LEFT JOIN "Product" p ON p."id" = s."productId"
    WHERE true ${machineFilter(scope, Prisma.sql`s."machineId"`)}
    ORDER BY s."machineId", s."rack", s."row", s."col"`;
  const out = new Map<string, ShelfSlot[]>();
  for (const { machineId, ...slot } of rows) {
    const list = out.get(machineId) ?? [];
    list.push(slot);
    out.set(machineId, list);
  }
  return out;
}

export type StockHealth = { products: number; out: number; low: number; negative: number; ok: number };

export function health(items: StockItem[]): StockHealth {
  const out = items.filter((i) => i.stock <= 0).length;
  const low = items.filter((i) => i.stock > 0 && i.stock <= i.par).length;
  return { products: items.length, out, low, negative: items.filter((i) => i.stock < 0).length, ok: items.length - out - low };
}


export type LastRestock = { at: Date; source: 'app' | 'haha'; by: string | null };

/** Latest restock per machine: a visit recorded here, or a Haha "Restock" operation, whichever is later. */
export async function lastRestocks(): Promise<Map<string, LastRestock>> {
  const [visits, haha] = await Promise.all([
    prisma.$queryRaw<{ machineId: string; at: Date; by: string | null }[]>`
      SELECT DISTINCT ON ("machineId") "machineId", "at", "userEmail" AS by FROM "RestockVisit" ORDER BY "machineId", "at" DESC`,
    prisma.$queryRaw<{ machineId: string; at: Date; by: string | null }[]>`
      SELECT DISTINCT ON ("machineId") "machineId", "at", COALESCE("operatorName", "operatorEmail") AS by FROM "RestockRecord"
      WHERE "opLabel" ILIKE 'restock%' ORDER BY "machineId", "at" DESC`,
  ]);
  const out = new Map<string, LastRestock>();
  for (const v of visits) out.set(v.machineId, { at: v.at, source: 'app', by: v.by });
  for (const h of haha) {
    const cur = out.get(h.machineId);
    if (!cur || h.at > cur.at) out.set(h.machineId, { at: h.at, source: 'haha', by: h.by });
  }
  return out;
}

export type PickLine = { productId: string | null; name: string; units: number; image: string | null };

/** Units sold per product at a machine since an instant: what to bring to put the machine back where it was. */
export async function soldSince(machineId: string, since: Date): Promise<PickLine[]> {
  return prisma.$queryRaw<PickLine[]>`
    SELECT i."productId", COALESCE(p."name", MAX(i."productName")) AS name, SUM(i."quantity")::int AS units, p."image"
    FROM "SaleItem" i LEFT JOIN "Product" p ON p."id" = i."productId"
    WHERE i."machineId" = ${machineId} AND i."saleAt" >= ${since} AND i."paid" = true AND i."isRefund" = false
    GROUP BY i."productId", p."name", p."image" ORDER BY units DESC, name ASC`;
}
