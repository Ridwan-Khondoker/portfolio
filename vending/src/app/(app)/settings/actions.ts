'use server';

import { revalidatePath } from 'next/cache';
import { requestMeta, requireActionUser } from '@/lib/server/auth';
import { run, str } from '@/lib/server/actions';
import { audit } from '@/lib/security/audit';
import { encrypt } from '@/lib/security/crypto';
import { isEmail, normalizeEmail } from '@/lib/server/accounts';
import { evaluateAlerts } from '@/lib/server/alerts';
import { broadcast, channelsConfigured } from '@/lib/server/notify';
import { loadSettings, saveSettings, type AppSettings } from '@/lib/server/settings';
import type { ActionResult } from '@/components/ui/ActionForm';

const on = (fd: FormData, k: string) => fd.get(k) === 'on';

function int(fd: FormData, k: string, min: number, max: number, label: string): number {
  const raw = str(fd, k);
  if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return Number(raw);
}

export async function saveGeneralAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('ADMIN');
    const tz = str(fd, 'timeZone');
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
    } catch {
      throw new Error('Unknown time zone.');
    }
    const policy = str(fd, 'twoFactorPolicy');
    const patch: Partial<AppSettings> = {
      companyName: str(fd, 'companyName').slice(0, 60) || 'Vending',
      timeZone: tz,
      twoFactorPolicy: policy === 'admins' || policy === 'everyone' ? policy : 'optional',
      coverDays: int(fd, 'coverDays', 1, 60, 'Days of stock to bring'),
    };
    await saveSettings(patch, user.userId);
    await audit({ userId: user.userId, email: user.email, action: 'settings.general', details: patch, ...(await requestMeta()) });
    revalidatePath('/', 'layout');
    return { ok: true, message: 'Saved.' };
  });
}

export async function saveRulesAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('ADMIN');
    const rules: AppSettings['rules'] = {
      offline: on(fd, 'offline'),
      offlineMinutes: int(fd, 'offlineMinutes', 2, 1440, 'Offline minutes'),
      lowStock: on(fd, 'lowStock'),
      defaultPar: int(fd, 'defaultPar', 0, 999, 'Default par'),
      noSales: on(fd, 'noSales'),
      noSalesHours: int(fd, 'noSalesHours', 1, 720, 'No-sales hours'),
      restockDays: int(fd, 'restockDays', 0, 90, 'Restock days'),
      recount: on(fd, 'recount'),
      syncFailure: on(fd, 'syncFailure'),
      failedPayments: on(fd, 'failedPayments'),
    };
    await saveSettings({ rules }, user.userId);
    await audit({ userId: user.userId, email: user.email, action: 'settings.rules', details: rules, ...(await requestMeta()) });
    const r = await evaluateAlerts();
    revalidatePath('/', 'layout');
    return { ok: true, message: `Saved. ${r.open} alert${r.open === 1 ? '' : 's'} open under the new rules.` };
  });
}

export async function saveNotifyAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('ADMIN');
    const emails = [...new Set(str(fd, 'emails').split(/[\s,;]+/).filter(Boolean).map(normalizeEmail))];
    const bad = emails.filter((e) => !isEmail(e));
    if (bad.length) throw new Error(`Not an email address: ${bad.join(', ')}`);
    if (emails.length > 20) throw new Error('At most 20 recipients.');
    const digest = str(fd, 'digestHour');
    const cur = await loadSettings();
    const hook = str(fd, 'chatWebhook');
    let chatWebhookEnc = cur.chatWebhookEnc ?? null;
    if (on(fd, 'clearChat')) chatWebhookEnc = null;
    else if (hook) {
      let u: URL;
      try {
        u = new URL(hook);
      } catch {
        throw new Error('The Slack webhook must be a URL.');
      }
      if (u.protocol !== 'https:') throw new Error('The Slack webhook must start with https://');
      chatWebhookEnc = encrypt(hook);
    }
    const notify: AppSettings['notify'] = {
      emails,
      critical: on(fd, 'critical'),
      warning: on(fd, 'warning'),
      info: on(fd, 'info'),
      resolved: on(fd, 'resolved'),
      digestHour: digest === 'off' ? null : Math.min(23, Math.max(0, Number(digest) || 0)),
    };
    await saveSettings({ notify, chatWebhookEnc }, user.userId);
    await audit({ userId: user.userId, email: user.email, action: 'settings.notify', details: { ...notify, chat: !!chatWebhookEnc }, ...(await requestMeta()) });
    revalidatePath('/settings');
    return { ok: true, message: 'Saved.' };
  });
}

export async function testNotifyAction(): Promise<ActionResult> {
  return run(async () => {
    const user = await requireActionUser('ADMIN');
    const settings = await loadSettings();
    const ch = channelsConfigured(settings);
    if (!ch.email && !ch.chat) throw new Error('No channel is set up yet: add a Slack webhook, or RESEND_API_KEY and MAIL_FROM on the server.');
    const r = await broadcast(settings, '[Vending] Test notification', `This is a test from the vending dashboard, sent by ${user.email}. Alerts will arrive like this.`);
    await audit({ userId: user.userId, email: user.email, action: 'settings.notify_test', details: r, ...(await requestMeta()) });
    if (r.errors.length) return { ok: false, message: r.errors.join('; ') };
    return { ok: true, message: `Sent by ${r.sent.join(' and ')}.` };
  });
}
