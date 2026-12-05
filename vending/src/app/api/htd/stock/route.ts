// Stock for a set of machines: products at each machine with par levels, what to bring on the next visit (everything
// sold since the last restock), when each machine was last restocked, and the restock log.
import { prisma } from '@/lib/db';
import { machineList } from '@/lib/server/analytics';
import { badScope, image, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { loadSettings } from '@/lib/server/settings';
import { health, lastRestocks, machineStock, soldSince } from '@/lib/server/stock';
import { addDays, startOfDay, ymdIn } from '@/lib/time';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const scope = machineScope(new URL(req.url));
  if (!scope) return badScope();

  const settings = await loadSettings();
  const tz = settings.timeZone;
  const now = Date.now();
  const weekAgo = startOfDay(addDays(ymdIn(new Date(), tz), -6), tz);
  const [list, stock, restocks, visits, ops] = await Promise.all([
    machineList(true),
    machineStock(settings.rules.defaultPar, settings.coverDays, scope),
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
        items: items.map((i) => ({ ...i, image: image(i.image) })),
      };
    }),
  );

  const log = [
    ...visits.map((v) => ({ at: v.at, machineId: v.machineId, what: 'Restocked', source: 'Vending app', who: v.userEmail, note: v.note })),
    ...ops.map((o) => ({ at: o.at, machineId: o.machineId, what: o.opLabel, source: 'Haha app', who: o.operatorName || o.operatorEmail, note: null as string | null })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 200)
    .map((r) => ({ ...r, machineName: nameOf.get(r.machineId) ?? r.machineId }));

  return json({ timeZone: tz, rules: { defaultPar: settings.rules.defaultPar, restockDays: settings.rules.restockDays, coverDays: settings.coverDays }, machines, log });
}
