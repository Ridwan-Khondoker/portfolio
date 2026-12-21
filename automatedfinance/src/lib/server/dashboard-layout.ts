// Saved dashboard arrangements, one per person and dashboard. Only the order of widgets is stored; what a person may
// see is still decided by their role on every load (resolveOrder), so a saved layout can never widen access.
import { z } from 'zod';
import type { Role } from '@prisma/client';
import { prisma } from '@/lib/db';
import { DASHBOARD, WIDGET_IDS, resolveOrder, widgetsFor } from '@/lib/dashboard/widgets';

const MAX_WIDGETS = 50;

/** Strict shape for a layout sent by the browser: known widget ids only, no repeats. */
export const orderSchema = z
  .array(z.string().max(40))
  .min(1)
  .max(MAX_WIDGETS)
  .refine((ids) => ids.every((id) => WIDGET_IDS.has(id)), 'That layout names a widget that does not exist.')
  .refine((ids) => new Set(ids).size === ids.length, 'That layout lists a widget twice.');

/** Lenient read of a stored layout: anything unexpected counts as "no saved layout". */
function storedOrder(layout: unknown): string[] | null {
  const parsed = z.object({ order: z.array(z.string()) }).safeParse(layout);
  return parsed.success && parsed.data.order.length ? parsed.data.order : null;
}

export async function loadDashboardOrder(userId: string, role: Role, dashboard = DASHBOARD): Promise<{ order: string[]; saved: boolean }> {
  const row = await prisma.dashboardLayout.findUnique({ where: { userId_dashboard: { userId, dashboard } }, select: { layout: true } });
  const saved = storedOrder(row?.layout);
  return { order: resolveOrder(saved, role), saved: !!saved };
}

/** Validates and stores an order. Widgets the role may not see are dropped rather than stored. */
export async function saveDashboardOrder(userId: string, role: Role, order: unknown, dashboard = DASHBOARD): Promise<string[]> {
  const ids = orderSchema.parse(order);
  const visible = new Set(widgetsFor(role).map((w) => w.id));
  const clean = ids.filter((id) => visible.has(id));
  await prisma.dashboardLayout.upsert({
    where: { userId_dashboard: { userId, dashboard } },
    create: { userId, dashboard, layout: { order: clean } },
    update: { layout: { order: clean } },
  });
  return resolveOrder(clean, role);
}

/** Back to the default arrangement: the saved row is removed. */
export async function resetDashboardOrder(userId: string, role: Role, dashboard = DASHBOARD): Promise<string[]> {
  await prisma.dashboardLayout.deleteMany({ where: { userId, dashboard } });
  return resolveOrder(null, role);
}
