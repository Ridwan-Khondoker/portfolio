// The as-of / last import / sync facts shown as chips at the top of every page.
import { financeSettings, lastImportInfo, loadAppSettings } from './data';
import type { SyncChip } from '@/components/shell/StatusChips';

function fmtDate(ymd: string) {
  return new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function fmtWhen(d: Date | null) {
  if (!d) return 'never';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET';
}

export async function loadPageMeta() {
  const [app, info] = await Promise.all([loadAppSettings(), lastImportInfo()]);
  const settings = financeSettings(app);
  const st = info.lastSyncStatus ?? '';
  const sync: SyncChip = !info.lastSyncAt
    ? { text: 'not set up', tone: 'off' }
    : { text: `${fmtWhen(info.lastSyncAt)} · ${st || 'unknown'}`, tone: /^(committed|no changes)/i.test(st) ? 'ok' : /held/i.test(st) ? 'warn' : 'bad' };
  return {
    app,
    chips: { asOf: fmtDate(settings.asOf), asOfFixed: !!app.asOfDate, imported: fmtWhen(info.lastImportAt), sync },
  };
}
