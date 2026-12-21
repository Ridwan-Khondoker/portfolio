// The page's formatting helpers, ported from the clone kit's vending.blade.php ($at, $ago, $usd, $int, $pct, $change).
// Plain functions: used by server and client components alike. Dates may arrive as Date objects or ISO strings.

type When = Date | string | null | undefined;
const toDate = (v: When): Date | null => (v ? (v instanceof Date ? v : new Date(v)) : null);

/** "Dec 21, 5:16 AM" in the vending app's time zone; 'day' gives "Dec 21". */
export function at(v: When, tz: string, style: 'datetime' | 'day' = 'datetime'): string {
  const d = toDate(v);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return style === 'day'
    ? d.toLocaleDateString('en-US', { timeZone: tz, month: 'short', day: 'numeric' })
    : d.toLocaleString('en-US', { timeZone: tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** "5 minutes ago", "2 hours ago", "3 days ago", "never". */
export function ago(v: When, now = Date.now()): string {
  const d = toDate(v);
  if (!d) return 'never';
  const s = Math.round((now - d.getTime()) / 1000);
  const fmt = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ${s < 0 ? 'from now' : 'ago'}`;
  const a = Math.abs(s);
  if (a < 60) return fmt(a, 'second');
  if (a < 3600) return fmt(Math.floor(a / 60), 'minute');
  if (a < 86400) return fmt(Math.floor(a / 3600), 'hour');
  if (a < 86400 * 7) return fmt(Math.floor(a / 86400), 'day');
  if (a < 86400 * 30) return fmt(Math.floor(a / (86400 * 7)), 'week');
  if (a < 86400 * 365) return fmt(Math.floor(a / (86400 * 30)), 'month');
  return fmt(Math.floor(a / (86400 * 365)), 'year');
}

export function usd(v: number | null | undefined): string {
  const n = Number(v ?? 0);
  return `${n < 0 ? '−$' : '$'}${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function int(v: number | null | undefined): string {
  return Math.trunc(Number(v ?? 0)).toLocaleString('en-US');
}

export function pct(ratio: number | null | undefined, digits = 0): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '—';
  return `${(ratio * 100).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
}

/** "+12%", "−4%", "±0%", or null when there's nothing earlier to compare with. */
export function change(current: number, previous: number): string | null {
  if (Number(previous) <= 0) return null;
  const delta = Math.round(((Number(current) - Number(previous)) / Number(previous)) * 100);
  return `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${Math.abs(delta)}%`;
}

export function plural(n: number, word: string): string {
  return n === 1 ? word : `${word}s`;
}

/** Hour labels as the kit's Carbon 'ga' format gives them: "12am", "3pm". */
export function hourLabel(h: number): string {
  return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'am' : 'pm'}`;
}

export const PAID_STATUSES = ['PAID', 'PARTIALLY_PAID', 'PUSH_SUCCESS'];

export const severityClass = (s: string) => (s === 'CRITICAL' ? 'hb-badge--bad' : s === 'WARNING' ? 'hb-badge--warn' : 'hb-badge--mute');
export const severityLabel = (s: string) => (s === 'CRITICAL' ? 'Critical' : s === 'WARNING' ? 'Warning' : 'Info');

/** Initials for a product without a picture (the cooler's fallback). */
export function initials(name: string | null | undefined): string {
  return (
    String(name ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  );
}
