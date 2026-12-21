// Alert rules, evaluated after every sync. Each rule produces the set of problems that exist right now; the set is
// reconciled with the open alerts: new problems open (and notify), persisting ones update, gone ones resolve.
import type { AlertSeverity, Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { addDays, duration, fmtDateTime, fmtUsd, hourIn, startOfDay, ymdIn } from '@/lib/time';
import { broadcast, link } from './notify';
import { loadSettings, saveSettings, type AppSettings } from './settings';
import { lastRestocks, machineStock, type StockItem } from './stock';

export type Condition = {
  key: string;
  type: 'OFFLINE' | 'LOW_STOCK' | 'RESTOCK_DUE' | 'RECOUNT' | 'NO_SALES' | 'SYNC' | 'PAYMENT';
  severity: AlertSeverity;
  machineId?: string;
  title: string;
  detail?: string;
  data?: Prisma.InputJsonValue;
};

export const TYPE_LABEL: Record<Condition['type'], string> = {
  OFFLINE: 'Machine offline',
  LOW_STOCK: 'Low stock',
  RESTOCK_DUE: 'Restock due',
  RECOUNT: 'Recount needed',
  NO_SALES: 'No sales',
  SYNC: 'Data sync',
  PAYMENT: 'Payment problem',
};

const label = (m: { name: string; displayName: string | null }) => m.displayName || m.name;

export async function currentConditions(settings: AppSettings, now = new Date()): Promise<Condition[]> {
  const { rules, timeZone: tz } = settings;
  const out: Condition[] = [];
  const machines = await prisma.machine.findMany({ where: { removed: false }, orderBy: { name: 'asc' } });

  if (rules.offline) {
    for (const m of machines) {
      if (m.isOnline || m.status === 'RETURNED') continue;
      const since = now.getTime() - m.stateSince.getTime();
      if (since < rules.offlineMinutes * 60_000) continue;
      out.push({
        key: `offline:${m.id}`,
        type: 'OFFLINE',
        severity: 'CRITICAL',
        machineId: m.id,
        title: `${label(m)} is offline`,
        detail: `Offline for ${duration(since)} (since ${fmtDateTime(m.stateSince, tz)}). Customers can't buy until it reconnects: check power and the cellular signal.`,
      });
    }
  }

  const stock = rules.lowStock || rules.recount ? await machineStock(rules.defaultPar) : new Map<string, StockItem[]>();
  for (const m of machines) {
    const items = stock.get(m.id) ?? [];
    // Only counts that can be true: Haha goes negative when restocks aren't recorded, and those mean "unknown".
    const low = items.filter((i) => i.stock >= 0 && i.stock <= i.par);
    if (rules.lowStock && low.length) {
      const empty = low.filter((i) => i.stock === 0);
      const names = low
        .slice(0, 6)
        .map((i) => `${i.name} (${i.stock})`)
        .join(', ');
      out.push({
        key: `lowstock:${m.id}`,
        type: 'LOW_STOCK',
        severity: 'WARNING',
        machineId: m.id,
        title: `${label(m)}: ${low.length} product${low.length === 1 ? '' : 's'} low or empty`,
        detail: `${empty.length} empty, ${low.length - empty.length} at or below par: ${names}${low.length > 6 ? ', …' : ''}.`,
        data: { items: low.map((i) => ({ productId: i.productId, name: i.name, stock: i.stock, par: i.par })) },
      });
    }
    const negative = items.filter((i) => i.stock < 0);
    if (rules.recount && negative.length) {
      out.push({
        key: `recount:${m.id}`,
        type: 'RECOUNT',
        severity: 'INFO',
        machineId: m.id,
        title: `${label(m)}: ${negative.length} stock count${negative.length === 1 ? '' : 's'} below zero`,
        detail: `Haha counted more sales than recorded stock for ${negative.length} product${negative.length === 1 ? '' : 's'}, so their real stock is unknown. Restock through the Haha app (or adjust the counts there) so it can track stock.`,
        data: { items: negative.map((i) => ({ productId: i.productId, name: i.name, stock: i.stock })) },
      });
    }
  }

  if (rules.restockDays > 0) {
    const last = await lastRestocks();
    for (const m of machines) {
      const r = last.get(m.id);
      if (!r) continue; // no baseline yet: the machine page asks the team to record one
      const days = (now.getTime() - r.at.getTime()) / 86400_000;
      if (days < rules.restockDays) continue;
      out.push({
        key: `restockdue:${m.id}`,
        type: 'RESTOCK_DUE',
        severity: 'WARNING',
        machineId: m.id,
        title: `${label(m)}: last restock ${Math.floor(days)} days ago`,
        detail: `Last restocked ${fmtDateTime(r.at, tz)}${r.by ? ` by ${r.by}` : ''}. The machine page has a pick list of everything sold since then.`,
      });
    }
  }

  if (rules.noSales) {
    const last = await prisma.$queryRaw<{ machineId: string; last: Date; recent: number }[]>`
      SELECT "machineId", MAX("saleAt") AS last, COUNT(*) FILTER (WHERE "saleAt" >= now() - interval '30 days')::int AS recent
      FROM "Sale" WHERE "status" IN ('PAID','PARTIALLY_PAID','PUSH_SUCCESS') GROUP BY "machineId"`;
    const lastBy = new Map(last.map((r) => [r.machineId, r]));
    for (const m of machines) {
      const l = lastBy.get(m.id);
      if (!l || !m.isOnline) continue; // offline is its own alert; machines that never sold aren't flagged
      const gap = now.getTime() - l.last.getTime();
      // Quiet machines get more slack: 4x their average gap between orders over the last 30 days.
      const usualGap = l.recent > 0 ? (30 * 86400_000) / l.recent : 7 * 86400_000;
      const threshold = Math.max(rules.noSalesHours * 3600_000, 4 * usualGap);
      if (gap < threshold) continue;
      out.push({
        key: `nosales:${m.id}`,
        type: 'NO_SALES',
        severity: 'WARNING',
        machineId: m.id,
        title: `${label(m)}: no sales for ${duration(gap)}`,
        detail: `Last paid order ${fmtDateTime(l.last, tz)}; it usually sells every ${duration(usualGap)}. The machine is online, so check the door, card reader and that it's stocked and visible.`,
      });
    }
  }

  if (rules.syncFailure) {
    const recent = await prisma.syncRun.findMany({ where: { finishedAt: { not: null } }, orderBy: { startedAt: 'desc' }, take: 3 });
    const lastOk = await prisma.syncRun.findFirst({ where: { ok: true }, orderBy: { startedAt: 'desc' } });
    if (recent.length === 3 && recent.every((r) => r.ok === false)) {
      out.push({
        key: 'sync',
        type: 'SYNC',
        severity: 'CRITICAL',
        title: 'Haha data sync is failing',
        detail: `The last ${recent.length} syncs failed (${recent[0]!.message ?? 'unknown error'}). Last good sync: ${lastOk ? fmtDateTime(lastOk.startedAt, tz) : 'never'}. Figures and alerts are stale until it recovers.`,
      });
    }
  }

  if (rules.failedPayments) {
    const since = new Date(now.getTime() - 72 * 3600_000);
    const failed = await prisma.sale.findMany({
      where: { saleAt: { gte: since }, status: { in: ['UNPAID', 'PUSH_FAILED'] } },
      include: { machine: { select: { name: true, displayName: true } } },
      orderBy: { saleAt: 'desc' },
    });
    for (const s of failed) {
      out.push({
        key: `payment:${s.id}`,
        type: 'PAYMENT',
        severity: 'INFO',
        machineId: s.machineId,
        title: `${label(s.machine)}: ${s.status === 'UNPAID' ? 'unpaid order' : 'payment failed'} ${fmtUsd(Number(s.total))}`,
        detail: `Order ${s.id} at ${fmtDateTime(s.saleAt, tz)}: ${s.units} item${s.units === 1 ? '' : 's'} taken, payment not collected. Follow up in the Haha app if the card can be charged again.`,
        data: { saleId: s.id },
      });
    }
  }

  return out;
}

const SEVERITY_ON: Record<AlertSeverity, keyof AppSettings['notify']> = { CRITICAL: 'critical', WARNING: 'warning', INFO: 'info' };

export async function evaluateAlerts(now = new Date()): Promise<{ opened: number; resolved: number; open: number }> {
  const settings = await loadSettings();
  const conditions = await currentConditions(settings, now);
  const open = await prisma.alert.findMany({ where: { resolvedAt: null } });
  const openByKey = new Map(open.map((a) => [a.key, a]));
  const live = new Set(conditions.map((c) => c.key));
  const toNotify: { id: string; c: Condition; resolved?: boolean }[] = [];
  let opened = 0;
  let resolved = 0;

  for (const c of conditions) {
    const prev = openByKey.get(c.key);
    const data = { type: c.type, severity: c.severity, machineId: c.machineId ?? null, title: c.title, detail: c.detail ?? null, data: c.data ?? undefined, lastSeenAt: now };
    if (prev) {
      await prisma.alert.update({ where: { id: prev.id }, data });
    } else {
      const a = await prisma.alert.create({ data: { key: c.key, ...data, openedAt: now } });
      opened++;
      if (settings.notify[SEVERITY_ON[c.severity]]) toNotify.push({ id: a.id, c });
    }
  }
  for (const a of open) {
    if (live.has(a.key)) continue;
    await prisma.alert.update({ where: { id: a.id }, data: { resolvedAt: now } });
    resolved++;
    if (a.severity === 'CRITICAL' && a.notifiedAt && settings.notify.resolved) {
      toNotify.push({ id: a.id, resolved: true, c: { key: a.key, type: a.type as Condition['type'], severity: a.severity, machineId: a.machineId ?? undefined, title: a.title } });
    }
  }

  for (const n of toNotify) {
    const subject = n.resolved ? `Resolved: ${resolvedTitle(n.c)}` : `${n.c.severity === 'CRITICAL' ? 'Critical' : n.c.severity === 'WARNING' ? 'Warning' : 'Notice'}: ${n.c.title}`;
    const text = n.resolved
      ? `${resolvedTitle(n.c)} (${fmtDateTime(now, settings.timeZone)}).\n\n${link('/dashboard?tab=alerts')}`
      : `${n.c.detail ?? ''}\n\n${link(n.c.machineId ? `/dashboard?machine=${encodeURIComponent(n.c.machineId)}` : '/dashboard?tab=alerts')}`;
    const r = await broadcast(settings, `[Vending] ${subject}`, text);
    if (!n.resolved && (r.sent.length || r.errors.length)) {
      await prisma.alert.update({ where: { id: n.id }, data: { notifiedAt: r.sent.length ? now : null, notifyError: r.errors.join('; ').slice(0, 500) || null } });
    }
  }

  return { opened, resolved, open: conditions.length };
}

function resolvedTitle(c: Condition): string {
  if (c.type === 'OFFLINE') return c.title.replace(/ is offline$/, ' is back online');
  if (c.type === 'SYNC') return 'Haha data sync recovered';
  return `${c.title} (cleared)`;
}

// ---------------------------------------------------------------- daily summary

/** Once a day at the configured local hour: yesterday's sales per machine, open alerts and the restock list. */
export async function maybeSendDigest(now = new Date()): Promise<boolean> {
  const settings = await loadSettings();
  const { digestHour } = settings.notify;
  const tz = settings.timeZone;
  const today = ymdIn(now, tz);
  if (digestHour === null || hourIn(now, tz) < digestHour || settings.lastDigestDate === today) return false;
  await saveSettings({ lastDigestDate: today });

  const y = addDays(today, -1);
  const from = startOfDay(y, tz);
  const to = startOfDay(today, tz);
  const sales = await prisma.$queryRaw<{ machineId: string; orders: bigint; revenue: number }[]>`
    SELECT "machineId", COUNT(*) AS orders, COALESCE(SUM("total" - "refunded"), 0)::float AS revenue
    FROM "Sale" WHERE "saleAt" >= ${from} AND "saleAt" < ${to} AND "status" IN ('PAID','PARTIALLY_PAID','PUSH_SUCCESS') GROUP BY "machineId"`;
  const machines = await prisma.machine.findMany({ where: { removed: false }, orderBy: { name: 'asc' } });
  const stock = await machineStock(settings.rules.defaultPar);
  const alerts = await prisma.alert.findMany({ where: { resolvedAt: null, severity: { in: ['CRITICAL', 'WARNING'] } }, orderBy: [{ severity: 'asc' }, { openedAt: 'asc' }] });
  const total = sales.reduce((a, s) => a + s.revenue, 0);
  const orders = sales.reduce((a, s) => a + Number(s.orders), 0);

  const lines = [`Yesterday (${y}): ${fmtUsd(total)} from ${orders} orders.`, ''];
  for (const m of machines) {
    const s = sales.find((r) => r.machineId === m.id);
    lines.push(`• ${label(m)}: ${fmtUsd(s?.revenue ?? 0)}, ${Number(s?.orders ?? 0)} orders${m.isOnline ? '' : ' (OFFLINE)'}`);
  }
  lines.push('', alerts.length ? `Open alerts (${alerts.length}):` : 'No open alerts.');
  for (const a of alerts) lines.push(`• ${a.title}`);
  lines.push('', 'Restock list:');
  let any = false;
  for (const m of machines) {
    const low = (stock.get(m.id) ?? []).filter((i) => i.stock >= 0 && i.stock <= i.par);
    if (!low.length) continue;
    any = true;
    lines.push(`${label(m)}: ${low.map((i) => `${i.name} (${i.stock})`).join(', ')}`);
  }
  if (!any) lines.push('Nothing at or below par (counts below zero are left out: their real stock is unknown).');
  lines.push('', link('/dashboard'));
  await broadcast(settings, `[Vending] Daily summary ${today}`, lines.join('\n'));
  return true;
}
