// Orders for a set of machines, newest first, 50 a page. Same filters as the Orders page (range, status, search),
// plus ?machine= to narrow to one machine of the set.
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { machineList } from '@/lib/server/analytics';
import { badScope, json, machineScope, money, serviceAuth } from '@/lib/server/htd';
import { STATUS_FILTERS, orderTotals, orderWhere, parseOrderFilters } from '@/lib/server/orders';
import { loadSettings } from '@/lib/server/settings';
import { STATUS_LABEL } from '@/lib/haha/types';

const PER_PAGE = 50;

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();

  const { timeZone: tz } = await loadSettings();
  const f = await parseOrderFilters(Object.fromEntries(url.searchParams), tz);
  const machine = f.machine && scope.includes(f.machine) ? f.machine : undefined;
  const where: Prisma.SaleWhereInput = { ...orderWhere({ ...f, machine: undefined }), machineId: machine ?? { in: scope } };
  const page = Math.max(1, Math.min(1000, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1));

  const [totals, sales, list] = await Promise.all([
    orderTotals(where),
    prisma.sale.findMany({ where, orderBy: { saleAt: 'desc' }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { items: { orderBy: { line: 'asc' } } } }),
    machineList(true),
  ]);
  const nameOf = new Map(list.map((m) => [m.id, m.name]));

  return json({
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
  });
}
