// A shelf recount after a restock visit: what is on the shelf now, per product. Saved as a restock visit by the person
// (so the pick list starts fresh) plus one StockCount per product, which replaces Haha's count until Haha records a
// newer stock operation for the machine. The one thing the dashboards write.
import { prisma } from '@/lib/db';
import { evaluateAlerts } from './alerts';

export class RecountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecountError';
  }
}

export type RecountInput = { machineId: string; by: string; counts: { productId: string; count: number }[] };

const PRODUCT_ID = /^[A-Za-z0-9_.:-]{1,64}$/;
export const MAX_COUNT = 999;

export async function recordRecount(input: RecountInput): Promise<{ visitId: string; at: Date; counted: number }> {
  const by = input.by.trim().toLowerCase();
  if (!by || by.length > 254) throw new RecountError('Who counted is required.');
  if (!Array.isArray(input.counts) || input.counts.length === 0) throw new RecountError('Enter at least one count.');
  if (input.counts.length > 500) throw new RecountError('Too many counts.');

  const machine = await prisma.machine.findUnique({ where: { id: input.machineId }, select: { id: true, removed: true } });
  if (!machine || machine.removed) throw new RecountError('That machine was not found.');

  // Only products on the machine's shelves can be counted; the last value given for a product wins.
  const onShelf = new Set((await prisma.slot.findMany({ where: { machineId: machine.id, productId: { not: null } }, select: { productId: true } })).map((s) => s.productId!));
  const counts = new Map<string, number>();
  for (const c of input.counts) {
    if (typeof c?.productId !== 'string' || !PRODUCT_ID.test(c.productId)) throw new RecountError('Unknown product.');
    if (!Number.isInteger(c.count) || c.count < 0 || c.count > MAX_COUNT) throw new RecountError(`Counts must be whole numbers from 0 to ${MAX_COUNT}.`);
    if (!onShelf.has(c.productId)) throw new RecountError(`Product ${c.productId} is not on this machine's shelves.`);
    counts.set(c.productId, c.count);
  }

  const at = new Date();
  const visit = await prisma.$transaction(async (tx) => {
    const v = await tx.restockVisit.create({ data: { machineId: machine.id, at, userEmail: by, note: `Shelf recount (${counts.size} product${counts.size === 1 ? '' : 's'})` } });
    await tx.stockCount.createMany({ data: [...counts].map(([productId, count]) => ({ machineId: machine.id, productId, count, countedAt: at, visitId: v.id, userEmail: by })) });
    return v;
  });
  // Low-stock and restock-due alerts follow the new counts right away.
  await evaluateAlerts().catch((e: Error) => console.error('[recount] alert check failed:', e.message));
  return { visitId: visit.id, at, counted: counts.size };
}
