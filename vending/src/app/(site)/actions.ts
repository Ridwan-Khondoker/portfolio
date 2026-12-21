'use server';

// The landing page's contact form. Public: no session needed (the proxy still requires a same-origin POST). Bots, sizes
// and floods are handled in lib/server/leads.
import { requestMeta } from '@/lib/server/auth';
import { submitLead, type LeadResult } from '@/lib/server/leads';

const field = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.slice(0, 4000) : '';
};

/** The form's state: the result, and on an error what was typed (React clears a form after its action runs). */
export type InquiryState = LeadResult & { values?: Record<'name' | 'email' | 'phone' | 'company' | 'message', string> };

export async function sendInquiryAction(_: InquiryState | null, fd: FormData): Promise<InquiryState> {
  const values = { name: field(fd, 'name'), email: field(fd, 'email'), phone: field(fd, 'phone'), company: field(fd, 'company'), message: field(fd, 'message') };
  try {
    const { ip } = await requestMeta();
    const res = await submitLead({ ...values, website: field(fd, 'website') }, ip);
    return res.ok ? res : { ...res, values };
  } catch (e) {
    console.error('[lead]', (e as Error).message);
    return { ok: false, message: 'Something went wrong on our side. Please try again in a minute.', values };
  }
}
