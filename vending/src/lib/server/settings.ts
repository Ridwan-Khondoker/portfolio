// App settings live in the Setting table as one JSON row ("app"); anything missing falls back to these defaults.
import { prisma } from '@/lib/db';
import { imageBase } from '@/lib/env';

export type AlertRules = {
  offline: boolean;
  offlineMinutes: number;
  lowStock: boolean;
  /** Default restock level: a product is low when a machine holds this many or fewer (per-product par overrides it). */
  defaultPar: number;
  noSales: boolean;
  /** Minimum quiet period; a machine is also given 4x its usual gap between orders (last 30 days) before it's flagged. */
  noSalesHours: number;
  /** Flag a machine when this many days pass since its last recorded restock (0 = off). */
  restockDays: number;
  /** Negative Haha counts: a low-priority "recount" notice per machine. */
  recount: boolean;
  syncFailure: boolean;
  failedPayments: boolean;
};

export type Notify = {
  emails: string[];
  /** Which severities send a message (the alert centre always shows everything). */
  critical: boolean;
  warning: boolean;
  info: boolean;
  /** Tell people when a critical alert clears (e.g. a machine came back online). */
  resolved: boolean;
  /** Daily restock and sales summary, sent at this local hour (0-23); null = off. */
  digestHour: number | null;
};

export type AppSettings = {
  companyName: string;
  timeZone: string;
  twoFactorPolicy: 'optional' | 'admins' | 'everyone';
  rules: AlertRules;
  notify: Notify;
  /** Restock suggestions bring enough to cover this many days of sales. */
  coverDays: number;
  /** Encrypted Slack (or compatible) incoming-webhook URL. */
  chatWebhookEnc?: string | null;
  lastDigestDate?: string | null;
  /** Who gets the landing page's contact-form inquiries (blank: every active admin). */
  leadEmails: string[];
};

export const DEFAULTS: AppSettings = {
  companyName: 'Lux Life',
  timeZone: 'America/New_York',
  twoFactorPolicy: 'optional',
  rules: { offline: true, offlineMinutes: 15, lowStock: true, defaultPar: 2, noSales: true, noSalesHours: 24, restockDays: 7, recount: true, syncFailure: true, failedPayments: true },
  notify: { emails: [], critical: true, warning: true, info: false, resolved: true, digestHour: 7 },
  coverDays: 7,
  chatWebhookEnc: null,
  lastDigestDate: null,
  leadEmails: [],
};

export async function loadSettings(): Promise<AppSettings> {
  const row = await prisma.setting.findUnique({ where: { key: 'app' } });
  const v = (row?.value ?? {}) as Partial<AppSettings>;
  const policy = await prisma.setting.findUnique({ where: { key: 'twoFactorPolicy' } });
  return {
    ...DEFAULTS,
    ...v,
    twoFactorPolicy: policy?.value === 'admins' || policy?.value === 'everyone' ? policy.value : 'optional',
    rules: { ...DEFAULTS.rules, ...(v.rules ?? {}) },
    notify: { ...DEFAULTS.notify, ...(v.notify ?? {}) },
  };
}

export async function saveSettings(patch: Partial<AppSettings>, userId?: string): Promise<AppSettings> {
  const cur = await loadSettings();
  const { twoFactorPolicy, ...rest } = { ...cur, ...patch };
  await prisma.setting.upsert({ where: { key: 'app' }, create: { key: 'app', value: rest, updatedById: userId }, update: { value: rest, updatedById: userId } });
  // The 2FA policy keeps its own row: the account code reads it from there.
  await prisma.setting.upsert({ where: { key: 'twoFactorPolicy' }, create: { key: 'twoFactorPolicy', value: twoFactorPolicy, updatedById: userId }, update: { value: twoFactorPolicy, updatedById: userId } });
  return loadSettings();
}

/** Absolute product image URL (the API returns paths like "/img/2026/…" or "cos/imgs/…"). */
export function productImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https:\/\//i.test(path)) return path;
  // Encode the path (file names can be Chinese), but keep the CDN's own query ("?imageMogr2/format/webp") as it is:
  // an encoded "?" turns it into part of the file name, and the CDN answers 404.
  const q = path.indexOf('?');
  const file = (q < 0 ? path : path.slice(0, q)).replace(/^\/+/, '');
  const query = q < 0 ? '' : path.slice(q + 1);
  const safeQuery = /^[\w./=&-]*$/.test(query) ? query : encodeURIComponent(query);
  return `${imageBase()}/${file.split('/').map(encodeURIComponent).join('/')}${query ? `?${safeQuery}` : ''}`;
}
