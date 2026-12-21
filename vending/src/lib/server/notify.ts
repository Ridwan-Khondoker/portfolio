// Outbound messages: email through Resend (RESEND_API_KEY + MAIL_FROM) and/or a Slack-compatible incoming webhook
// (Settings). Both are optional; the alert centre in the app always has everything.
import { prisma } from '@/lib/db';
import { appOrigin } from '@/lib/env';
import { decrypt } from '@/lib/security/crypto';
import type { AppSettings } from './settings';

export function mailConfigured(): boolean {
  return !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export async function sendEmail(to: string[], subject: string, text: string, replyTo?: string): Promise<void> {
  if (!mailConfigured()) throw new Error('Email is not configured (RESEND_API_KEY, MAIL_FROM).');
  if (!to.length) throw new Error('No email recipients.');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to, subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    // Resend explains itself ("The ridwankhondoker.dev domain is not verified…"): keep that, on one short line.
    const why = await res
      .json()
      .then((b: { message?: unknown }) => (typeof b?.message === 'string' ? b.message : ''))
      .catch(() => '');
    throw new Error(`Email failed (${res.status})${why ? `: ${why.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`);
  }
}

export function chatWebhookUrl(settings: AppSettings): string | null {
  if (!settings.chatWebhookEnc) return null;
  try {
    return decrypt(settings.chatWebhookEnc);
  } catch {
    return null;
  }
}

export async function sendChat(url: string, text: string): Promise<void> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Chat webhook failed (${res.status})`);
}

/** Configured recipients, or every active admin when none are set. */
export async function recipients(settings: AppSettings): Promise<string[]> {
  if (settings.notify.emails.length) return settings.notify.emails;
  return (await prisma.user.findMany({ where: { role: 'ADMIN', active: true }, select: { email: true } })).map((u) => u.email);
}

export function channelsConfigured(settings: AppSettings): { email: boolean; chat: boolean } {
  return { email: mailConfigured(), chat: !!chatWebhookUrl(settings) };
}

/** Send on every configured channel. Returns the errors (empty when everything went out or nothing is configured). */
export async function broadcast(settings: AppSettings, subject: string, text: string): Promise<{ sent: string[]; errors: string[] }> {
  const sent: string[] = [];
  const errors: string[] = [];
  if (mailConfigured()) {
    try {
      await sendEmail(await recipients(settings), subject, text);
      sent.push('email');
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  const chat = chatWebhookUrl(settings);
  if (chat) {
    try {
      await sendChat(chat, `*${subject}*\n${text}`);
      sent.push('chat');
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return { sent, errors };
}

export function link(path: string): string {
  return `${appOrigin()}${path}`;
}
