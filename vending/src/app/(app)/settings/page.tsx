import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { appOrigin, hahaWebhookSecret } from '@/lib/env';
import { hahaConfigured } from '@/lib/haha/client';
import { loadSettings } from '@/lib/server/settings';
import { channelsConfigured, mailConfigured } from '@/lib/server/notify';
import { fmtDateTime } from '@/lib/time';
import { Card } from '@/components/ui/Card';
import { ActionForm, Submit } from '@/components/ui/ActionForm';
import { Alert as Notice, inputClass } from '@/components/ui/Field';
import { SyncNow } from '@/components/SyncNow';
import { PageHead, td, th } from '@/components/vend';
import { saveGeneralAction, saveNotifyAction, saveRulesAction, testNotifyAction } from './actions';

export const metadata = { title: 'Settings' };

const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'];

function Check({ name, label, checked, hint }: { name: string; label: string; checked: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 py-1">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 h-4 w-4 accent-[#b45309]" />
      <span>
        <span className="text-[13.5px] text-ink">{label}</span>
        {hint && <span className="block text-[12px] text-muted">{hint}</span>}
      </span>
    </label>
  );
}

function Num({ name, label, value, min, max, suffix }: { name: string; label: string; value: number; min: number; max: number; suffix?: string }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-body">
      <span className="min-w-0 flex-1">{label}</span>
      <input type="number" name={name} defaultValue={value} min={min} max={max} required className="tabular w-20 rounded-md border border-line bg-paper px-2 py-1 text-right" />
      {suffix && <span className="w-12 text-muted">{suffix}</span>}
    </label>
  );
}

export default async function SettingsPage() {
  await requirePageUser('ADMIN');
  const s = await loadSettings();
  const ch = channelsConfigured(s);
  const runs = await prisma.syncRun.findMany({ orderBy: { startedAt: 'desc' }, take: 12 });
  const webhooks = await prisma.webhookEvent.count();
  const tz = s.timeZone;

  return (
    <div>
      <PageHead title="Settings" sub="Admins only. Changes apply at the next check (within a minute)." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="General">
          <ActionForm action={saveGeneralAction} className="space-y-3">
            <label className="block text-[12.5px] font-medium text-body">
              Business name
              <input name="companyName" defaultValue={s.companyName} maxLength={60} className={`${inputClass} mt-1`} />
            </label>
            <label className="block text-[12.5px] font-medium text-body">
              Time zone (days, hours and “today” use this)
              <select name="timeZone" defaultValue={s.timeZone} className={`${inputClass} mt-1`}>
                {[...new Set([s.timeZone, ...ZONES])].map((z) => (
                  <option key={z} value={z}>
                    {z.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12.5px] font-medium text-body">
              Two-step verification
              <select name="twoFactorPolicy" defaultValue={s.twoFactorPolicy} className={`${inputClass} mt-1`}>
                <option value="optional">Optional for everyone</option>
                <option value="admins">Required for admins</option>
                <option value="everyone">Required for everyone</option>
              </select>
            </label>
            <Num name="coverDays" label="Restock suggestions bring enough for" value={s.coverDays} min={1} max={60} suffix="days" />
            <Submit>Save</Submit>
          </ActionForm>
        </Card>

        <Card title="Alert rules">
          <ActionForm action={saveRulesAction} className="space-y-1">
            <Check name="offline" label="Machine offline" checked={s.rules.offline} hint="Critical. Customers can't buy while a machine is offline." />
            <Num name="offlineMinutes" label="…after it has been offline for" value={s.rules.offlineMinutes} min={2} max={1440} suffix="min" />
            <Check name="lowStock" label="Low or empty stock" checked={s.rules.lowStock} hint="One alert per machine listing the products at or below par." />
            <Num name="defaultPar" label="Default par (products can override it)" value={s.rules.defaultPar} min={0} max={999} suffix="units" />
            <Num name="restockDays" label="Restock due after (0 = off)" value={s.rules.restockDays} min={0} max={90} suffix="days" />
            <Check name="noSales" label="Machine stopped selling" checked={s.rules.noSales} hint="Online but no paid order for this long and 4× its usual gap between orders." />
            <Num name="noSalesHours" label="…for at least" value={s.rules.noSalesHours} min={1} max={720} suffix="hours" />
            <Check name="failedPayments" label="Unpaid orders and failed payments" checked={s.rules.failedPayments} />
            <Check name="recount" label="Stock counts below zero (recount needed)" checked={s.rules.recount} />
            <Check name="syncFailure" label="Haha sync failing" checked={s.rules.syncFailure} hint="Three failed syncs in a row." />
            <div className="pt-2">
              <Submit>Save rules</Submit>
            </div>
          </ActionForm>
        </Card>

        <Card title="Notifications" className="scroll-mt-28" note="Alerts always show in the app. Messages go out once when an alert opens (and when a critical one clears).">
          <div id="notifications" />
          {!ch.email && !ch.chat && (
            <div className="mb-3">
              <Notice tone="warn">No channel is connected yet, so nobody is notified outside the app.</Notice>
            </div>
          )}
          <ActionForm action={saveNotifyAction} className="space-y-3">
            <div>
              <p className="text-[12.5px] font-medium text-body">
                Email {mailConfigured() ? <span className="text-signal">· connected</span> : <span className="text-muted">· not connected (set RESEND_API_KEY and MAIL_FROM on the server)</span>}
              </p>
              <textarea name="emails" defaultValue={s.notify.emails.join(', ')} rows={2} placeholder="Blank = every admin" className={`${inputClass} mt-1`} />
            </div>
            <div>
              <p className="text-[12.5px] font-medium text-body">Slack incoming webhook {ch.chat ? <span className="text-signal">· connected</span> : <span className="text-muted">· not set</span>}</p>
              <input name="chatWebhook" type="url" placeholder={ch.chat ? 'Saved (hidden). Paste a new URL to replace it.' : 'https://hooks.slack.com/services/…'} className={`${inputClass} mt-1`} autoComplete="off" />
              {ch.chat && <Check name="clearChat" label="Remove the Slack webhook" checked={false} />}
            </div>
            <fieldset>
              <legend className="text-[12.5px] font-medium text-body">Send</legend>
              <Check name="critical" label="Critical alerts (offline, sync down)" checked={s.notify.critical} />
              <Check name="warning" label="Warnings (stock, restock due, no sales)" checked={s.notify.warning} />
              <Check name="info" label="Info (payment problems, recounts)" checked={s.notify.info} />
              <Check name="resolved" label="When a critical alert clears" checked={s.notify.resolved} />
            </fieldset>
            <label className="block text-[12.5px] font-medium text-body">
              Daily summary (yesterday&apos;s sales, open alerts, restock list)
              <select name="digestHour" defaultValue={s.notify.digestHour === null ? 'off' : String(s.notify.digestHour)} className={`${inputClass} mt-1`}>
                <option value="off">Off</option>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`} ({tz.split('/').pop()?.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </label>
            <Submit>Save notifications</Submit>
          </ActionForm>
          <ActionForm action={testNotifyAction} className="mt-3 border-t border-line-soft pt-3">
            <Submit variant="ghost" size="sm">
              Send a test message
            </Submit>
          </ActionForm>
        </Card>

        <Card title="Haha connection" actions={<SyncNow />}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-muted">API credentials</dt>
            <dd className={hahaConfigured() ? 'text-signal' : 'text-danger'}>{hahaConfigured() ? 'Set (read-only use)' : 'Missing: set HAHA_APP_KEY and HAHA_APP_SECRET'}</dd>
            <dt className="text-muted">Schedule</dt>
            <dd className="text-ink">Machines and sales every 2 min · stock every 10 min · full refresh every 6 h</dd>
            <dt className="text-muted">Webhook URL</dt>
            <dd className="font-mono text-[12px] break-all text-ink">{appOrigin()}/api/webhooks/haha</dd>
            <dt className="text-muted">Webhook secret</dt>
            <dd className={hahaWebhookSecret() ? 'text-signal' : 'text-muted'}>{hahaWebhookSecret() ? `Set · ${webhooks} event${webhooks === 1 ? '' : 's'} received` : 'Not set (optional: polling already covers everything)'}</dd>
          </dl>
          <table className="mt-4 w-full text-[12.5px]">
            <thead>
              <tr>
                <th className={`${th} pl-0!`}>Started</th>
                <th className={th}>Kind</th>
                <th className={th}>Result</th>
                <th className={`${th} pr-0!`}>Details</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => {
                const c = (r.counts ?? {}) as { sales?: { sales?: number }; stock?: { slots?: number } };
                return (
                  <tr key={String(r.id)} className="border-t border-line-soft">
                    <td className={`${td} pl-0 whitespace-nowrap`}>{fmtDateTime(r.startedAt, tz)}</td>
                    <td className={td}>
                      {r.kind}
                      {r.trigger !== 'schedule' ? ` (${r.trigger})` : ''}
                    </td>
                    <td className={`${td} ${r.ok === false ? 'text-danger' : r.ok ? 'text-signal' : 'text-muted'}`}>{r.ok === null ? 'running' : r.ok ? 'ok' : 'failed'}</td>
                    <td className={`${td} pr-0 text-muted`}>
                      {r.ok === false
                        ? r.message
                        : [c.sales?.sales !== undefined ? `${c.sales.sales} orders` : null, c.stock?.slots !== undefined ? `${c.stock.slots} slots` : null, r.message].filter(Boolean).join(' · ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
