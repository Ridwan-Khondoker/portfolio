'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requestMeta, requireActionUser } from '@/lib/server/auth';
import { run, str } from '@/lib/server/actions';
import { audit } from '@/lib/security/audit';
import { evaluateAlerts } from '@/lib/server/alerts';
import type { ActionResult } from '@/components/ui/ActionForm';

async function machineOr404(id: string) {
  const m = await prisma.machine.findUnique({ where: { id } });
  if (!m) throw new Error('Machine not found.');
  return m;
}

/** "Mark restocked": starts a new pick-list period for the machine. */
export async function markRestockedAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('EDITOR');
    const m = await machineOr404(str(fd, 'machineId'));
    const note = str(fd, 'note').slice(0, 500) || null;
    await prisma.restockVisit.create({ data: { machineId: m.id, userId: user.userId, userEmail: user.email, note } });
    await audit({ userId: user.userId, email: user.email, action: 'machine.restocked', target: m.id, details: { note }, ...(await requestMeta()) });
    await evaluateAlerts();
    revalidatePath(`/machines/${m.id}`);
    return { ok: true, message: 'Restock recorded. The pick list starts again from now.' };
  });
}

export async function undoRestockAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('EDITOR');
    const v = await prisma.restockVisit.findUnique({ where: { id: str(fd, 'visitId') } });
    if (!v) throw new Error('That restock record no longer exists.');
    await prisma.restockVisit.delete({ where: { id: v.id } });
    await audit({ userId: user.userId, email: user.email, action: 'machine.restock_removed', target: v.machineId, details: { at: v.at.toISOString() }, ...(await requestMeta()) });
    await evaluateAlerts();
    revalidatePath(`/machines/${v.machineId}`);
    return { ok: true, message: 'Restock record removed.' };
  });
}

export async function updateMachineAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('EDITOR');
    const m = await machineOr404(str(fd, 'machineId'));
    const displayName = str(fd, 'displayName').slice(0, 80) || null;
    const notes = str(fd, 'notes').slice(0, 2000) || null;
    await prisma.machine.update({ where: { id: m.id }, data: { displayName, notes } });
    await audit({ userId: user.userId, email: user.email, action: 'machine.updated', target: m.id, details: { displayName }, ...(await requestMeta()) });
    revalidatePath(`/machines/${m.id}`);
    return { ok: true, message: 'Saved.' };
  });
}
