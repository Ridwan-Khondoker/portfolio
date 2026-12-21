'use server';

import { ZodError } from 'zod';
import { ForbiddenError, requireActionUser } from '@/lib/server/auth';
import { str } from '@/lib/server/actions';
import { resetDashboardOrder, saveDashboardOrder } from '@/lib/server/dashboard-layout';
import type { ActionResult } from '@/components/ui/ActionForm';

// Any signed-in person may arrange their own dashboard. These don't use run(): a layout is a display preference,
// so saving one must not invalidate the cached financial figures.

function failure(err: unknown, what: string): ActionResult {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  if (err instanceof ZodError) return { ok: false, message: err.issues[0]?.message ?? `The layout could not be ${what}.` };
  console.error('[layout]', err instanceof Error ? err.message : err);
  return { ok: false, message: `The layout could not be ${what}. Try again.` };
}

/** fd.order: the widget ids as a JSON array, in their new order. */
export async function saveDashboardLayoutAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const me = await requireActionUser('VIEWER');
    let order: unknown;
    try {
      order = JSON.parse(str(fd, 'order') || 'null');
    } catch {
      return { ok: false, message: 'That layout could not be read.' };
    }
    const saved = await saveDashboardOrder(me.userId, me.role, order);
    return { ok: true, message: 'Layout saved.', data: { order: saved } };
  } catch (err) {
    return failure(err, 'saved');
  }
}

export async function resetDashboardLayoutAction(_: ActionResult, _fd: FormData): Promise<ActionResult> {
  try {
    const me = await requireActionUser('VIEWER');
    const order = await resetDashboardOrder(me.userId, me.role);
    return { ok: true, message: 'Layout reset to the default.', data: { order } };
  } catch (err) {
    return failure(err, 'reset');
  }
}
