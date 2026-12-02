// Pulls Haha data into our database. Three cadences, all read-only against Haha:
//   live   (every 2 min):  machine list + online state, sales from yesterday and today
//   stock  (every 10 min): live + product catalogue, planograms (slot stock) for every machine, restocks (14 days)
//   full   (first run, then every 6 h): everything above plus 30 days of sales; the very first run backfills all sales
// Each run is recorded in SyncRun, and alerts are re-evaluated afterwards. A lease row stops two runs overlapping
// (two app instances, or the CLI while the server is running).
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { hahaAll, hahaConfigured, hahaGet } from '@/lib/haha/client';
import { date, dec, normalizeSale, num, type RawMarket, type RawPlanogram, type RawProduct, type RawRestock, type RawSale } from '@/lib/haha/types';
import { addDays, ymdIn } from '@/lib/time';
import { loadSettings } from './settings';

export type SyncKind = 'live' | 'stock' | 'full';
export const INTERVAL_MS: Record<SyncKind, number> = { live: 2 * 60_000, stock: 10 * 60_000, full: 6 * 60 * 60_000 };

// ---------------------------------------------------------------- pieces

/** Machines and their online state. Records a MachineEvent whenever online/offline flips. */
export async function syncMachines(): Promise<{ machines: number; changed: number }> {
  const rows = await hahaAll<RawMarket>('/markets');
  const now = new Date();
  let changed = 0;
  const seen = new Set<string>();
  for (const m of rows) {
    if (!m?.marketId) continue;
    const id = String(m.marketId);
    seen.add(id);
    const online = !!m.isOnline;
    const prev = await prisma.machine.findUnique({ where: { id }, select: { isOnline: true } });
    const data = {
      name: (m.marketName || id).slice(0, 200),
      location: m.marketLocation?.slice(0, 300) || null,
      timeZone: m.timeZone || null,
      deviceType: m.deviceType || null,
      status: m.status || null,
      isOnline: online,
      numberOfDoors: m.numberOfDoors ?? null,
      numberOfLayers: m.numberOfLayers ?? null,
      networkCard: m.networkCard || null,
      activatedAt: date(m.activationDate),
      hahaCreatedAt: date(m.createdAt),
      hahaUpdatedAt: date(m.updatedAt),
      removed: false,
      ...(online ? { lastOnlineAt: now } : {}),
    };
    if (!prev) {
      await prisma.machine.create({ data: { id, ...data, stateSince: now, events: { create: { online, at: now } } } });
      continue;
    }
    if (prev.isOnline !== online) {
      changed++;
      await prisma.$transaction([prisma.machine.update({ where: { id }, data: { ...data, stateSince: now } }), prisma.machineEvent.create({ data: { machineId: id, online, at: now } })]);
    } else {
      await prisma.machine.update({ where: { id }, data });
    }
  }
  // Machines Haha no longer lists (decommissioned) stay for history but leave the live views.
  if (seen.size) await prisma.machine.updateMany({ where: { id: { notIn: [...seen] }, removed: false }, data: { removed: true } });
  return { machines: seen.size, changed };
}

/** Sales and restocks can name a machine we haven't seen (removed before our first sync): keep a placeholder. */
async function ensureMachines(ids: Iterable<string>, names: Map<string, string> = new Map()) {
  const want = [...new Set(ids)];
  if (!want.length) return;
  const have = new Set((await prisma.machine.findMany({ where: { id: { in: want } }, select: { id: true } })).map((m) => m.id));
  const missing = want.filter((id) => !have.has(id));
  if (missing.length) await prisma.machine.createMany({ data: missing.map((id) => ({ id, name: names.get(id) || id, removed: true })), skipDuplicates: true });
}

export async function syncProducts(): Promise<{ products: number }> {
  const rows = await hahaAll<RawProduct>('/products', {}, { pauseMs: 300 });
  const ids: string[] = [];
  for (const p of rows) {
    if (!p?.productId) continue;
    const id = String(p.productId);
    ids.push(id);
    const data = {
      code: p.productCode || null,
      name: (p.productName || id).slice(0, 300),
      alias: p.alias || null,
      externalId: p.productExternalId || null,
      cost: p.cost === undefined || p.cost === '' ? null : dec(p.cost),
      price: p.price === undefined || p.price === '' ? null : dec(p.price),
      currency: p.priceUnit || null,
      image: p.productImage || null,
      onSale: true,
    };
    await prisma.product.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  if (ids.length) await prisma.product.updateMany({ where: { id: { notIn: ids }, onSale: true }, data: { onSale: false } });
  return { products: ids.length };
}

/** Slot-level stock from each machine's active planogram (replaces that machine's slots). */
export async function syncStock(): Promise<{ machines: number; slots: number; failed: string[] }> {
  const machines = await prisma.machine.findMany({ where: { removed: false }, select: { id: true } });
  let slots = 0;
  const failed: string[] = [];
  for (const m of machines) {
    let plan: RawPlanogram;
    try {
      plan = await hahaGet<RawPlanogram>(`/markets/${encodeURIComponent(m.id)}/planograms`);
    } catch (e) {
      failed.push(`${m.id}: ${(e as Error).message}`);
      continue;
    }
    const rows: Prisma.SlotCreateManyInput[] = [];
    const seen = new Set<string>();
    for (const rack of plan?.racks ?? []) {
      for (const c of rack.cells ?? []) {
        const k = `${rack.name}|${c.rowIndex}|${c.columnIndex}`;
        if (seen.has(k)) continue;
        seen.add(k);
        rows.push({
          machineId: m.id,
          rack: String(rack.name).slice(0, 100),
          row: Math.trunc(num(c.rowIndex)),
          col: Math.trunc(num(c.columnIndex)),
          productId: c.productId || null,
          productName: c.productName?.slice(0, 300) || null,
          stock: Math.trunc(num(c.productsInventory)),
          capacity: Math.trunc(num(c.productsCapacity)),
        });
      }
    }
    // Products only on a planogram (not in the on-sale catalogue) still need a row for names and par levels.
    const productIds = [...new Set(rows.map((r) => r.productId).filter(Boolean))] as string[];
    if (productIds.length) {
      const known = new Set((await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true } })).map((p) => p.id));
      const extra = rows.filter((r) => r.productId && !known.has(r.productId));
      if (extra.length)
        await prisma.product.createMany({ data: [...new Map(extra.map((r) => [r.productId!, { id: r.productId!, name: r.productName || r.productId!, onSale: false }])).values()], skipDuplicates: true });
    }
    await prisma.$transaction([
      prisma.slot.deleteMany({ where: { machineId: m.id } }),
      prisma.slot.createMany({ data: rows }),
      prisma.machine.update({ where: { id: m.id }, data: { planogramId: plan?.planogramId ? String(plan.planogramId) : null, planogramAt: date(plan?.lastChangeDtm), stockSyncedAt: new Date() } }),
    ]);
    slots += rows.length;
  }
  return { machines: machines.length - failed.length, slots, failed };
}

/** Sales paid on or after `fromYmd` (merchant-local date), or every sale when fromYmd is null. */
export async function syncSales(fromYmd: string | null): Promise<{ sales: number; items: number }> {
  const rows = await hahaAll<RawSale>('/sales', { sort: 'pay_time_desc', ...(fromYmd ? { start_time: fromYmd } : {}) }, { pauseMs: 700, maxPages: 500 });
  let items = 0;
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100).filter((s) => s?.saleId && s.marketId);
    if (!chunk.length) continue;
    const normalized = chunk.map((s) => ({ ...normalizeSale(s), raw: s }));
    await ensureMachines(normalized.map((n) => n.sale.machineId));
    const ids = normalized.map((n) => n.sale.id);
    const allItems = normalized.flatMap((n) => n.items.map((it) => ({ saleId: n.sale.id, ...it })));
    items += allItems.length;
    await prisma.$transaction([
      ...normalized.map((n) => {
        const data = { ...n.sale, raw: n.raw as unknown as Prisma.InputJsonValue };
        return prisma.sale.upsert({ where: { id: n.sale.id }, create: data, update: data });
      }),
      prisma.saleItem.deleteMany({ where: { saleId: { in: ids } } }),
      prisma.saleItem.createMany({ data: allItems }),
    ]);
  }
  return { sales: rows.length, items };
}

export async function syncRestocks(fromYmd: string | null): Promise<{ records: number }> {
  const rows = await hahaAll<RawRestock>('/restock/records', fromYmd ? { start_time: fromYmd } : {}, { pauseMs: 300 });
  const valid = rows.filter((r) => r?.restockOpLogId !== undefined && r.marketId);
  await ensureMachines(
    valid.map((r) => String(r.marketId)),
    new Map(valid.map((r) => [String(r.marketId), r.marketName || String(r.marketId)])),
  );
  for (const r of valid) {
    const id = String(r.restockOpLogId);
    const data = {
      machineId: String(r.marketId),
      machineName: r.marketName || null,
      opType: Math.trunc(num(r.operationType)),
      opLabel: r.operationTypeLabel || 'Stock change',
      operatorName: r.operatorUserName || null,
      operatorEmail: r.operatorEmail || null,
      at: date(r.createdAt) ?? new Date(),
    };
    await prisma.restockRecord.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  return { records: valid.length };
}

// ---------------------------------------------------------------- runs

const LEASE_KEY = 'syncLease';
const LEASE_MS = 15 * 60_000;

async function acquireLease(owner: string): Promise<boolean> {
  await prisma.$executeRaw`INSERT INTO "Setting" ("key", "value", "updatedAt") VALUES (${LEASE_KEY}, '{"until":0}'::jsonb, now()) ON CONFLICT ("key") DO NOTHING`;
  const until = Date.now() + LEASE_MS;
  const n = await prisma.$executeRaw`UPDATE "Setting" SET "value" = jsonb_build_object('until', ${until}::bigint, 'owner', ${owner}::text), "updatedAt" = now()
    WHERE "key" = ${LEASE_KEY} AND COALESCE(("value"->>'until')::bigint, 0) < ${Date.now()}::bigint`;
  return n === 1;
}

async function releaseLease(owner: string) {
  await prisma.$executeRaw`UPDATE "Setting" SET "value" = '{"until":0}'::jsonb, "updatedAt" = now() WHERE "key" = ${LEASE_KEY} AND "value"->>'owner' = ${owner}`;
}

export type RunResult = { ok: boolean; skipped?: string; message?: string; counts?: Record<string, unknown> };

export async function runSync(kind: SyncKind, trigger = 'schedule'): Promise<RunResult> {
  if (!hahaConfigured()) return { ok: false, skipped: 'Haha API credentials are not set.' };
  const owner = `${kind}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  if (!(await acquireLease(owner))) return { ok: false, skipped: 'Another sync is running.' };
  const run = await prisma.syncRun.create({ data: { kind, trigger } });
  const counts: Record<string, unknown> = {};
  try {
    const { timeZone } = await loadSettings();
    const today = ymdIn(new Date(), timeZone);
    counts.machines = await syncMachines();
    if (kind === 'stock' || kind === 'full') {
      counts.products = await syncProducts();
      counts.stock = await syncStock();
      counts.restocks = await syncRestocks(kind === 'full' ? addDays(today, -90) : addDays(today, -14));
    }
    if (kind === 'full') {
      const hasSales = (await prisma.sale.count()) > 0;
      counts.sales = await syncSales(hasSales ? addDays(today, -30) : null);
    } else {
      counts.sales = await syncSales(addDays(today, -1));
    }
    const stockFailed = (counts.stock as { failed?: string[] } | undefined)?.failed ?? [];
    const message = stockFailed.length ? `Stock not read for ${stockFailed.length} machine(s): ${stockFailed.join('; ').slice(0, 400)}` : null;
    await prisma.syncRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), ok: true, message, counts: counts as Prisma.InputJsonValue } });
    return { ok: true, counts, message: message ?? undefined };
  } catch (e) {
    const message = (e as Error).message.slice(0, 1000);
    await prisma.syncRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), ok: false, message, counts: counts as Prisma.InputJsonValue } });
    return { ok: false, message, counts };
  } finally {
    await releaseLease(owner);
  }
}

/** Run whichever cadence is due (at most one per call; a full run covers the others). */
export async function syncDue(): Promise<{ ran: SyncKind | null; result?: RunResult }> {
  const last = async (kind: SyncKind) =>
    (await prisma.syncRun.findFirst({ where: { kind, finishedAt: { not: null } }, orderBy: { startedAt: 'desc' }, select: { startedAt: true } }))?.startedAt.getTime() ?? 0;
  const now = Date.now();
  const [full, stock, live] = await Promise.all([last('full'), last('stock'), last('live')]);
  const kind: SyncKind | null =
    now - full >= INTERVAL_MS.full ? 'full' : now - Math.max(stock, full) >= INTERVAL_MS.stock ? 'stock' : now - Math.max(live, stock, full) >= INTERVAL_MS.live ? 'live' : null;
  if (!kind) return { ran: null };
  return { ran: kind, result: await runSync(kind) };
}

/** Housekeeping: keep a month of sync runs and webhook payloads. */
export async function pruneLogs() {
  const cutoff = new Date(Date.now() - 30 * 86400_000);
  await prisma.syncRun.deleteMany({ where: { startedAt: { lt: cutoff } } });
  await prisma.webhookEvent.deleteMany({ where: { receivedAt: { lt: cutoff } } });
}
