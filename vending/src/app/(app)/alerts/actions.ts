'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requestMeta, requireActionUser } from '@/lib/server/auth';
import { run, str } from '@/lib/server/actions';
import { audit } from '@/lib/security/audit';
import type { ActionResult } from '@/components/ui/ActionForm';

/** "I'm on it": marks an open alert as seen by someone (it still resolves by itself when the problem clears). */
export async function acknowledgeAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('EDITOR');
    const a = await prisma.alert.findUnique({ where: { id: str(fd, 'alertId') } });
    if (!a || a.resolvedAt) throw new Error('That alert is already closed.');
    const undo = !!a.acknowledgedAt;
    await prisma.alert.update({ where: { id: a.id }, data: undo ? { acknowledgedAt: null, acknowledgedBy: null } : { acknowledgedAt: new Date(), acknowledgedBy: user.email } });
    await audit({ userId: user.userId, email: user.email, action: undo ? 'alert.unacknowledged' : 'alert.acknowledged', target: a.key, ...(await requestMeta()) });
    revalidatePath('/alerts');
    return { ok: true, message: undo ? 'Marked as not handled.' : 'Marked as being handled.' };
  });
}
