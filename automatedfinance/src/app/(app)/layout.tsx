import { Suspense } from 'react';
import Link from 'next/link';
import { MotionConfig } from 'motion/react';
import { requirePageUser } from '@/lib/server/auth';
import { loadPageMeta } from '@/lib/server/meta';
import { loadAttention, type AttentionItem } from '@/lib/server/attention';
import { hasRole, ROLE_LABEL } from '@/lib/security/roles';
import { Mark } from '@/components/Mark';
import { Nav, type NavItem } from '@/components/shell/Nav';
import { UserMenu } from '@/components/shell/UserMenu';
import { PageMeta } from '@/components/shell/StatusChips';
import { MonotoneSwitch } from '@/components/shell/MonotoneSwitch';
import { BackToTop } from '@/components/motion/BackToTop';
import { ScrollProgress } from '@/components/motion/ScrollProgress';
import { ScrollReveal } from '@/components/motion/ScrollReveal';
import { Search } from '@/components/shell/Search';
import { Notifications } from '@/components/shell/Notifications';
import { PrimaryAction } from '@/components/shell/PrimaryAction';
import { ToastProvider } from '@/components/ui/Toast';

const NAV: NavItem[] = [
  { href: '/', label: 'Dashboard', keepFilters: true },
  { href: '/transactions', label: 'Transactions', keepFilters: true },
  { href: '/projections', label: 'Projections' },
  { href: '/recurring', label: 'Recurring' },
  { href: '/quality', label: 'Data quality' },
  { href: '/reconciliation', label: 'Reconciliation' },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const [{ app, chips }, attention] = await Promise.all([
    loadPageMeta(),
    loadAttention(user.role).catch((err: unknown) => {
      console.error('[attention]', err instanceof Error ? err.message : err);
      return [] as AttentionItem[];
    }),
  ]);
  const editor = hasRole(user.role, 'EDITOR');
  const admin = hasRole(user.role, 'ADMIN');
  const menuLinks = [
    { href: '/account', label: 'Account & security' },
    ...(editor ? [{ href: '/upload', label: 'Upload & sync' }] : []),
    ...(admin ? [{ href: '/settings', label: 'Settings' }, { href: '/users', label: 'Users' }] : []),
  ];
  const bell = attention.map(({ id, tone, title, detail, href, cta }) => ({ id, tone, title, detail, href, cta }));

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
      <meta name="csrf-token" content={user.csrfToken} />
      <a href="#main" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-on-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-hairline bg-bar backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1480px] items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-[10px]">
            <Mark size={30} />
            <span className="truncate text-[15px] font-semibold text-ink">
              {app.companyName} <span className="hidden font-normal text-muted min-[420px]:inline">Finance</span>
            </span>
          </Link>
          <div className="hidden min-w-0 flex-1 justify-center xl:flex">
            <Suspense>
              <Nav items={NAV} id="wide" />
            </Suspense>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            <Search />
            <MonotoneSwitch />
            <Notifications items={bell} />
            <Suspense>
              <PrimaryAction canUpload={editor} />
            </Suspense>
            <UserMenu email={user.email} name={user.name} roleLabel={ROLE_LABEL[user.role]} links={menuLinks} />
          </div>
        </div>
        <div className="mx-auto max-w-[1480px] px-4 pb-2.5 sm:px-6 xl:hidden">
          <Suspense>
            <Nav items={NAV} id="narrow" />
          </Suspense>
        </div>
        <ScrollProgress />
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1480px] px-4 pt-6 pb-24 outline-none sm:px-6">
        <PageMeta {...chips} />
        {children}
      </main>
      <ScrollReveal />
      <BackToTop />
      </ToastProvider>
    </MotionConfig>
  );
}
