import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { Card, SectionTitle } from '@/components/ui/Card';
import { ActionForm, Submit } from '@/components/ui/ActionForm';
import { inputClass } from '@/components/ui/Field';
import { PageHead, td, th } from '@/components/vend';
import { assignMachineAction, createBusinessAction, deleteBusinessAction, renameBusinessAction } from './actions';

export const metadata = { title: 'Businesses' };

// Host businesses: the buildings and companies where machines are placed. Their people sign in and see only their
// machines (orders, stock and alerts, no money). Admins only.
export default async function BusinessesPage() {
  await requirePageUser('ADMIN');
  const [businesses, machines] = await Promise.all([
    prisma.business.findMany({ orderBy: { name: 'asc' }, include: { users: { select: { email: true, active: true }, orderBy: { email: 'asc' } }, _count: { select: { machines: true } } } }),
    prisma.machine.findMany({ where: { removed: false }, orderBy: { id: 'asc' }, select: { id: true, name: true, displayName: true, location: true, businessId: true } }),
  ]);
  const nameOf = new Map(businesses.map((b) => [b.id, b.name]));

  return (
    <div>
      <PageHead
        title="Businesses"
        sub="The buildings and companies hosting your machines. Their people sign in and see only their own machines: orders, items, stock and alerts, never money."
      />

      <Card>
        <ActionForm action={createBusinessAction} className="flex flex-wrap items-center gap-2">
          <input name="name" required minLength={2} maxLength={80} placeholder="Business name, e.g. Riverside Towers" aria-label="New business name" className={`${inputClass} min-w-[16rem] flex-1`} />
          <Submit variant="brand">Add business</Submit>
        </ActionForm>
      </Card>

      <SectionTitle sub={`${businesses.length} ${businesses.length === 1 ? 'business' : 'businesses'}`}>Host businesses</SectionTitle>
      {businesses.length === 0 ? (
        <Card>
          <p className="text-[13.5px] text-muted">No host businesses yet. Add one above, place its machines below, then invite its people from the Users page.</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {businesses.map((b) => (
            <Card key={b.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{b.name}</p>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {b._count.machines} {b._count.machines === 1 ? 'machine' : 'machines'} ·{' '}
                    {b.users.length ? b.users.map((u) => u.email + (u.active ? '' : ' (deactivated)')).join(', ') : 'nobody invited yet'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ActionForm action={renameBusinessAction} className="flex items-center gap-1.5">
                    <input type="hidden" name="businessId" value={b.id} />
                    <input name="name" defaultValue={b.name} required minLength={2} maxLength={80} aria-label={`New name for ${b.name}`} className="w-48 rounded-md border border-line px-2 py-1.5 text-[13px]" />
                    <Submit size="sm" variant="ghost">
                      Rename
                    </Submit>
                  </ActionForm>
                  <Link href="/users" className="rounded-md px-2 py-1.5 text-[13px] font-semibold text-[#4d0091] hover:bg-[#f1ecff]">
                    Invite people ›
                  </Link>
                  <ActionForm action={deleteBusinessAction}>
                    <input type="hidden" name="businessId" value={b.id} />
                    <Submit size="sm" variant="danger" confirm={`Delete ${b.name}? Its machines become unassigned.`}>
                      Delete
                    </Submit>
                  </ActionForm>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <SectionTitle sub="A machine belongs to at most one business. Unassigned machines are seen by staff only.">Machines</SectionTitle>
      <Card className="overflow-x-auto">
        <table className="w-full text-[13.5px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Machine</th>
              <th className={th}>Placed with</th>
            </tr>
          </thead>
          <tbody>
            {machines.map((m) => (
              <tr key={m.id} className="border-b border-line-soft last:border-0">
                <td className={td}>
                  <span className="font-semibold text-ink">{m.displayName ?? m.name}</span>
                  <span className="block text-[12px] text-muted">{[m.location, m.id].filter(Boolean).join(' · ')}</span>
                </td>
                <td className={td}>
                  <ActionForm action={assignMachineAction} className="flex flex-wrap items-center gap-1.5">
                    <input type="hidden" name="machineId" value={m.id} />
                    <select name="businessId" defaultValue={m.businessId ?? ''} aria-label={`Business for ${m.displayName ?? m.name}`} className="rounded-md border border-line px-2 py-1.5 text-[13px]">
                      <option value="">No business (staff only)</option>
                      {businesses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <Submit size="sm" variant="ghost">
                      Save
                    </Submit>
                    {m.businessId && <span className="text-[12px] text-muted">now: {nameOf.get(m.businessId)}</span>}
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
