// Inquiries from the landing page's contact form. Saved first (the Leads page always has them), then emailed to the
// lead recipients when mail is set up. Bots are kept out by a hidden field and per-address and overall limits.
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { appOrigin } from '@/lib/env';
import { sha256 } from '@/lib/security/crypto';
import { isLocked, recordFailure } from '@/lib/security/rate-limit';
import { isEmail } from './accounts';
import { mailConfigured, sendEmail } from './notify';
import { loadSettings } from './settings';

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

export const LeadSchema = z.object({
  name: z.string().trim().min(2, 'Tell us your name.').max(100, 'That name is too long.'),
  email: z.string().trim().toLowerCase().max(254).refine(isEmail, 'Enter a valid email address.'),
  phone: optional(40).refine((v) => v === null || /^[0-9+().\-\s]{7,40}$/.test(v), 'Enter a valid phone number, or leave it blank.'),
  company: optional(120),
  message: z.string().trim().min(10, 'Tell us a little more (10 characters or more).').max(2000, 'Keep the message under 2,000 characters.'),
});
export type LeadInput = z.input<typeof LeadSchema>;

/** At most this many inquiries an hour from everyone together (beyond it, people are asked to email instead). */
export const LEADS_PER_HOUR = 60;

export type LeadResult = { ok: true; message: string } | { ok: false; message: string };

const THANKS = 'Thanks! Your message is in. We will get back to you soon.';

export async function submitLead(input: LeadInput & { website?: string }, ip: string): Promise<LeadResult> {
  // The hidden "website" field is left empty by people and filled in by bots: thank the bot, save nothing.
  if (input.website) return { ok: true, message: THANKS };
  const key = `lead:ip:${sha256(ip || 'unknown')}`;
  if (await isLocked([key])) return { ok: false, message: 'You have sent several messages already. Try again in 15 minutes.' };
  const parsed = LeadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form and try again.' };
  if ((await prisma.lead.count({ where: { createdAt: { gt: new Date(Date.now() - 3600_000) } } })) >= LEADS_PER_HOUR) {
    return { ok: false, message: 'We are getting a lot of messages right now. Try again in a little while.' };
  }
  // Every submission counts toward this address's limit (5 in 15 minutes).
  await recordFailure([key]);
  const lead = await prisma.lead.create({ data: parsed.data });
  await emailLead(lead.id);
  return { ok: true, message: THANKS };
}

/** Lead recipients: the Leads page's list, or every active admin. */
export async function leadRecipients(): Promise<string[]> {
  const s = await loadSettings();
  if (s.leadEmails.length) return s.leadEmails;
  return (await prisma.user.findMany({ where: { role: 'ADMIN', active: true, businessId: null }, select: { email: true } })).map((u) => u.email);
}

async function emailLead(id: string): Promise<void> {
  if (!mailConfigured()) return;
  const l = await prisma.lead.findUniqueOrThrow({ where: { id } });
  const text = [
    `New inquiry from the vending landing page.`,
    '',
    `Name: ${l.name}`,
    `Email: ${l.email}`,
    `Phone: ${l.phone ?? '–'}`,
    `Business or building: ${l.company ?? '–'}`,
    '',
    l.message,
    '',
    `All inquiries: ${appOrigin()}/leads`,
  ].join('\n');
  try {
    // One line only: names and companies come from strangers.
    const subject = `New inquiry: ${l.name}${l.company ? `, ${l.company}` : ''}`.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, 150);
    await sendEmail(await leadRecipients(), subject, text, l.email);
    await prisma.lead.update({ where: { id }, data: { emailedAt: new Date(), emailError: null } });
  } catch (e) {
    await prisma.lead.update({ where: { id }, data: { emailError: (e as Error).message.slice(0, 300) } });
  }
}
