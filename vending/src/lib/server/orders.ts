// Order list filters shared by the Orders page and its CSV export.
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { PAID_STATUSES } from '@/lib/haha/types';
import { parseRange, type Range } from './analytics';
import { sp, type SearchParams } from './params';

export const STATUS_FILTERS = [
  { key: 'paid', label: 'Paid' },
  { key: 'problems', label: 'Not paid' },
  { key: 'all', label: 'All' },
] as const;

export type OrderFilters = { range: Range; machine?: string; status: (typeof STATUS_FILTERS)[number]['key']; q: string };

export async function parseOrderFilters(params: SearchParams, tz: string): Promise<OrderFilters> {
  const range = await parseRange(params, tz, '7d');
  const status = STATUS_FILTERS.find((s) => s.key === sp(params, 'status'))?.key ?? 'paid';
  const machine = sp(params, 'machine') || undefined;
  return { range, machine, status, q: (sp(params, 'q') || '').trim().slice(0, 100) };
}

export function orderWhere(f: OrderFilters): Prisma.SaleWhereInput {
  const paid = [...PAID_STATUSES] as string[];
  return {
    saleAt: { gte: f.range.fromAt, lt: f.range.toAt },
    ...(f.machine ? { machineId: f.machine } : {}),
    ...(f.status === 'paid' ? { status: { in: paid } } : f.status === 'problems' ? { status: { notIn: paid } } : {}),
    ...(f.q ? { OR: [{ id: { contains: f.q } }, { items: { some: { productName: { contains: f.q, mode: 'insensitive' } } } }] } : {}),
  };
}

export async function orderTotals(where: Prisma.SaleWhereInput) {
  const a = await prisma.sale.aggregate({ where, _count: true, _sum: { total: true, tax: true, refunded: true, units: true } });
  return { orders: a._count, total: Number(a._sum.total ?? 0) - Number(a._sum.refunded ?? 0), tax: Number(a._sum.tax ?? 0), units: a._sum.units ?? 0 };
}

export function filterQuery(f: OrderFilters, extra: Record<string, string> = {}): string {
  const p: Record<string, string> = f.range.key === 'custom' ? { from: f.range.from, to: f.range.to } : { range: f.range.key };
  if (f.machine) p.machine = f.machine;
  if (f.status !== 'paid') p.status = f.status;
  if (f.q) p.q = f.q;
  return new URLSearchParams({ ...p, ...extra }).toString();
}
