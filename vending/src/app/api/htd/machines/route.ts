// Machines in scope with today / 7-day / 30-day sales, stock health, and the last sale and restock.
import { prisma } from '@/lib/db';
import { byMachine, machineList } from '@/lib/server/analytics';
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { loadSettings } from '@/lib/server/settings';
import { health, lastRestocks, machineStock } from '@/lib/server/stock';
import { DEVICE_TYPE_LABEL } from '@/lib/haha/types';
import { addDays, startOfDay, ymdIn } from '@/lib/time';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const scope = machineScope(new URL(req.url));
  if (!scope) return badScope();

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
    prisma.sale.groupBy({ by: ['machineId'], where: { machineId: { in: scope }, status: { in: ['PAID', 'PARTIALLY_PAID', 'PUSH_SUCCESS'] } }, _max: { saleAt: true } }),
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
  return json({ timeZone: tz, restockDays: settings.rules.restockDays, machines: rows });
}
