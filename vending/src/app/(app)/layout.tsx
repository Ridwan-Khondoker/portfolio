import { Suspense } from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { hasRole } from '@/lib/security/roles';
import { ago } from '@/lib/time';
import { Mark } from '@/components/Mark';
import { Nav, type NavItem } from '@/components/shell/Nav';
import { UserMenu } from '@/components/shell/UserMenu';
import { StatusChips } from '@/components/shell/StatusChips';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const [settings, machines, lastOk, lastRun, alertCounts] = await Promise.all([
    loadSettings(),
    prisma.machine.findMany({ where: { removed: false }, select: { isOnline: true } }),
    prisma.syncRun.findFirst({ where: { ok: true }, orderBy: { startedAt: 'desc' }, select: { startedAt: true } }),
    prisma.syncRun.findFirst({ where: { finishedAt: { not: null } }, orderBy: { startedAt: 'desc' }, select: { ok: true } }),
    prisma.alert.groupBy({ by: ['severity'], where: { resolvedAt: null }, _count: true }),
  ]);
  const count = (s: string) => alertCounts.find((a) => a.severity === s)?._count ?? 0;
  const alerts = { critical: count('CRITICAL'), warning: count('WARNING') };
  const age = lastOk ? Date.now() - lastOk.startedAt.getTime() : Infinity;
  const syncTone = !lastOk ? 'off' : lastRun?.ok === false || age > 30 * 60_000 ? 'bad' : age > 10 * 60_000 ? 'warn' : 'ok';

  const items: NavItem[] = [
    { href: '/', label: 'Dashboard' },
    { href: '/machines', label: 'Machines' },
    { href: '/inventory', label: 'Inventory' },
    { href: '/orders', label: 'Orders', keepRange: true },
    { href: '/analytics', label: 'Analytics', keepRange: true },
    { href: '/products', label: 'Products', keepRange: true },
    { href: '/restocks', label: 'Restocks' },
    { href: '/alerts', label: 'Alerts', badge: alerts.critical + alerts.warning },
  ];
  if (hasRole(user.role, 'ADMIN')) items.push({ href: '/settings', label: 'Settings' }, { href: '/users', label: 'Users' });
  const chips = <StatusChips online={machines.filter((m) => m.isOnline).length} total={machines.length} synced={ago(lastOk?.startedAt)} syncTone={syncTone} alerts={alerts} />;

  return (
    <>
      <meta name="csrf-token" content={user.csrfToken} />
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur-md supports-[backdrop-filter]:bg-paper/80 print:hidden">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <Mark size={28} />
            <span className="truncate text-[15px] font-semibold text-ink">
              {settings.companyName} <span className="font-normal text-muted">Vending</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 lg:flex">{chips}</div>
            <UserMenu email={user.email} name={user.name} role={user.role} />
          </div>
        </div>
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
          <Suspense>
            <Nav items={items} />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-[1320px] px-4 pt-6 pb-16 sm:px-6">
        <div className="mb-4 flex flex-wrap gap-2 lg:hidden print:hidden">{chips}</div>
        {children}
      </main>
    </>
  );
}
