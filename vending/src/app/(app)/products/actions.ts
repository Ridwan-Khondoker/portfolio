'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requestMeta, requireActionUser } from '@/lib/server/auth';
import { run, str } from '@/lib/server/actions';
import { audit } from '@/lib/security/audit';
import { evaluateAlerts } from '@/lib/server/alerts';
import type { ActionResult } from '@/components/ui/ActionForm';

/** Per-product restock level. Blank = use the default from Settings. */
export async function setParAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('EDITOR');
    const id = str(fd, 'productId');
    const raw = str(fd, 'par');
    if (raw && !/^\d{1,3}$/.test(raw)) throw new Error('Par must be a whole number from 0 to 999, or blank for the default.');
    const par = raw === '' ? null : Number(raw);
    const p = await prisma.product.findUnique({ where: { id } });
    if (!p) throw new Error('Product not found.');
    await prisma.product.update({ where: { id }, data: { parLevel: par } });
    await audit({ userId: user.userId, email: user.email, action: 'product.par', target: id, details: { par }, ...(await requestMeta()) });
    await evaluateAlerts();
    revalidatePath('/products');
    return { ok: true, message: par === null ? 'Using the default.' : `Par set to ${par}.` };
  });
}
