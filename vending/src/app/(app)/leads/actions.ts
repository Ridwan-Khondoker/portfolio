'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requestMeta, requireActionUser } from '@/lib/server/auth';
import { run, str } from '@/lib/server/actions';
import { audit } from '@/lib/security/audit';
import { isEmail, normalizeEmail } from '@/lib/server/accounts';
import { saveSettings } from '@/lib/server/settings';
import type { ActionResult } from '@/components/ui/ActionForm';

/** Mark an inquiry handled (someone replied) or open again. */
export async function setLeadHandledAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireActionUser('ADMIN');
    const id = str(fd, 'leadId');
    const handled = str(fd, 'handled') === '1';
    await prisma.lead.update({ where: { id }, data: handled ? { handledAt: new Date(), handledBy: admin.email } : { handledAt: null, handledBy: null } });
    await audit({ action: handled ? 'lead.handled' : 'lead.reopened', userId: admin.userId, target: id, ...(await requestMeta()) });
    revalidatePath('/leads');
    return { ok: true, message: handled ? 'Marked as handled.' : 'Open again.' };
  });
}

/** Who gets new inquiries by email (blank: every active admin). */
export async function saveLeadEmailsAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireActionUser('ADMIN');
    const emails = [...new Set(str(fd, 'emails').split(/[\s,;]+/).filter(Boolean).map(normalizeEmail))];
    const bad = emails.find((e) => !isEmail(e));
    if (bad) throw new Error(`“${bad}” is not an email address.`);
    if (emails.length > 10) throw new Error('Ten addresses at most.');
    await saveSettings({ leadEmails: emails }, admin.userId);
    await audit({ action: 'settings.lead_emails', userId: admin.userId, details: { count: emails.length }, ...(await requestMeta()) });
    revalidatePath('/leads');
    return { ok: true, message: emails.length ? 'Saved.' : 'Saved: new inquiries go to every admin.' };
  });
}
