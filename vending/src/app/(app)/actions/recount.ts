'use server';

import { revalidatePath } from 'next/cache';
import { ForbiddenError, requestMeta, requireActionUser } from '@/lib/server/auth';
import { run } from '@/lib/server/actions';
import { audit } from '@/lib/security/audit';
import { RecountError, recordRecount } from '@/lib/server/recount';
import type { ActionResult } from '@/components/ui/ActionForm';

/**
 * Save a shelf recount from the Stock tab (Editors and Admins). The kit's rules: keys are 'p' + product id; blank
 * boxes are skipped; counts are whole numbers from 0 to 999; at least one is required. Recorded as a restock visit by
 * the signed-in person, and the counts replace Haha's until Haha records a newer stock operation.
 */
export async function saveRecountAction(machineId: unknown, counts: unknown): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('EDITOR');
    // Host businesses' people are Viewers; this is the second lock: recounts are for staff only.
    if (user.businessId) throw new ForbiddenError();
    if (typeof machineId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(machineId)) return { ok: false, message: 'That machine was not found.' };
    const list: { productId: string; count: number }[] = [];
    const entries = counts && typeof counts === 'object' && !(counts instanceof FormData) ? Object.entries(counts as Record<string, unknown>) : [];
    for (const [key, raw] of entries) {
      const text = raw === null || raw === undefined ? '' : String(raw).trim();
      if (text === '' || !/^p[A-Za-z0-9_.:-]{1,64}$/.test(key)) continue;
      const n = Number(text);
      if (!/^\d+$/.test(text) || !Number.isInteger(n) || n < 0 || n > 999) return { ok: false, message: 'Counts must be whole numbers from 0 to 999.' };
      list.push({ productId: key.slice(1), count: n });
    }
    if (!list.length) return { ok: false, message: 'Enter at least one count.' };
    try {
      const r = await recordRecount({ machineId, by: user.email, counts: list });
      await audit({ userId: user.userId, email: user.email, action: 'machine.recount', target: machineId, details: { products: r.counted }, ...(await requestMeta()) });
      revalidatePath('/dashboard');
      return { ok: true, message: `Recount saved. ${r.counted} ${r.counted === 1 ? 'product' : 'products'} counted. The pick list starts fresh from now.` };
    } catch (e) {
      if (e instanceof RecountError) return { ok: false, message: e.message };
      throw e;
    }
  });
}
