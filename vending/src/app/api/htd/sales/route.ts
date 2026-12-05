// Sales analytics for a set of machines over a range (?range=today|7d|30d|90d|ytd|all or ?from=&to=, local dates).
import { STATUS_LABEL } from '@/lib/haha/types';
import { RANGES, bucketDays, byHour, byMachine, byWeekday, daily, exceptions, machineList, parseRange, products, summary } from '@/lib/server/analytics';
import { badScope, image, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { loadSettings } from '@/lib/server/settings';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();

  const { timeZone: tz } = await loadSettings();
  const range = await parseRange(Object.fromEntries(url.searchParams), tz, '30d');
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

  return json({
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
  });
}
