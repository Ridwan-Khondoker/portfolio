// Alerts for a set of machines: everything open, and the last 100 resolved. ?global=1 adds the alerts that aren't
// about one machine (the Haha sync failing), for people who look after the whole fleet.
import { prisma } from '@/lib/db';
import { machineList } from '@/lib/server/analytics';
import { TYPE_LABEL } from '@/lib/server/alerts';
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { loadSettings } from '@/lib/server/settings';

type Item = { name: string; stock: number; par?: number };

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();
  const global = url.searchParams.get('global') === '1';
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
    typeLabel: TYPE_LABEL[a.type as keyof typeof TYPE_LABEL] ?? a.type,
    severity: a.severity,
    machineId: a.machineId,
    machineName: a.machineId ? (nameOf.get(a.machineId) ?? a.machineId) : null,
    title: a.title,
    detail: a.detail,
    items: (((a.data as { items?: Item[] } | null)?.items ?? []) as Item[]).slice(0, 40).map((i) => ({ name: i.name, stock: i.stock, par: i.par ?? null })),
    openedAt: a.openedAt,
    lastSeenAt: a.lastSeenAt,
    resolvedAt: a.resolvedAt,
    acknowledgedAt: a.acknowledgedAt,
    acknowledgedBy: a.acknowledgedBy,
  });

  return json({ timeZone: settings.timeZone, rules: settings.rules, open: open.map(shape), resolved: resolved.map(shape) });
}
