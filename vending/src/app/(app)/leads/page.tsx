import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { leadRecipients } from '@/lib/server/leads';
import { mailConfigured } from '@/lib/server/notify';
import { fmtDateTime } from '@/lib/time';
import { Card, SectionTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ActionForm, Submit } from '@/components/ui/ActionForm';
import { inputClass } from '@/components/ui/Field';
import { PageHead } from '@/components/vend';
import { saveLeadEmailsAction, setLeadHandledAction, testLeadEmailAction } from './actions';

export const metadata = { title: 'Leads' };

// Inquiries from the landing page's contact form, newest first. Admins only.
export default async function LeadsPage() {
  await requirePageUser('ADMIN');
  const [settings, leads, to] = await Promise.all([loadSettings(), prisma.lead.findMany({ orderBy: { createdAt: 'desc' }, take: 300 }), leadRecipients()]);
  const open = leads.filter((l) => !l.handledAt).length;
  const mail = mailConfigured();

  return (
    <div>
      <PageHead title="Leads" sub={`Messages from the contact form on the home page. ${open} open.`} />

      <Card>
        <ActionForm action={saveLeadEmailsAction} className="space-y-2">
          <p className="text-[12.5px] font-medium text-body">
            Email new inquiries to{' '}
            {mail ? <span className="text-signal">· email connected</span> : <span className="text-muted">· email not connected yet (RESEND_API_KEY and MAIL_FROM on the server): inquiries are saved here either way</span>}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input name="emails" defaultValue={settings.leadEmails.join(', ')} placeholder="Blank = every admin" aria-label="Email inquiries to" className={`${inputClass} min-w-[16rem] flex-1`} />
            <Submit variant="ghost">Save</Submit>
          </div>
          <p className="text-[12px] text-muted">Now going to: {to.length ? to.join(', ') : 'nobody (add an admin or an address)'}</p>
        </ActionForm>
        {mail && (
          <ActionForm action={testLeadEmailAction} className="mt-3 border-t border-line pt-3">
            <Submit variant="ghost">Send a test email</Submit>
          </ActionForm>
        )}
      </Card>

      <SectionTitle sub={`${leads.length} ${leads.length === 1 ? 'message' : 'messages'}`}>Inquiries</SectionTitle>
      {leads.length === 0 ? (
        <Card>
          <p className="text-[13.5px] text-muted">No inquiries yet. They appear here as soon as someone sends the form on the home page.</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {leads.map((l) => (
            <Card key={l.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    {l.name}
                    {l.company && <span className="font-normal text-muted"> · {l.company}</span>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
                    <a className="font-semibold text-[#4d0091] hover:underline" href={`mailto:${l.email}`}>
                      {l.email}
                    </a>
                    {l.phone && (
                      <a className="text-[#4d0091] hover:underline" href={`tel:${l.phone.replace(/[^0-9+]/g, '')}`}>
                        {l.phone}
                      </a>
                    )}
                    <span className="text-muted">{fmtDateTime(l.createdAt, settings.timeZone)}</span>
                    {l.handledAt ? <Badge tone="green">Handled{l.handledBy ? ` by ${l.handledBy}` : ''}</Badge> : <Badge tone="amber">Open</Badge>}
                    {l.emailedAt ? <Badge tone="neutral">Emailed</Badge> : l.emailError ? <Badge tone="red">Email failed</Badge> : null}
                  </p>
                </div>
                <ActionForm action={setLeadHandledAction}>
                  <input type="hidden" name="leadId" value={l.id} />
                  <input type="hidden" name="handled" value={l.handledAt ? '0' : '1'} />
                  <Submit size="sm" variant="ghost">
                    {l.handledAt ? 'Reopen' : 'Mark handled'}
                  </Submit>
                </ActionForm>
              </div>
              <p className="mt-2 whitespace-pre-line text-[13.5px] text-body">{l.message}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
