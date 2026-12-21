import Link from 'next/link';
import { currentUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { Mark } from '@/components/Mark';
import { UserMenu } from '@/components/shell/UserMenu';

// The app shell: a 4rem top bar (the Vending page's sticky tabs sit right under it), and the admin pages that live
// outside the Vending page: Products (prices, costs and par levels), Settings and Users. The Vending page is public, so
// the shell renders signed out too (a Sign in button); every other page here checks the session itself.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const settings = await loadSettings();
  const admin = user?.role === 'ADMIN';
  const link = 'rounded-lg px-2.5 py-1.5 text-[13.5px] font-semibold text-[#605f56] hover:bg-[#f1ecff] hover:text-[#4d0091]';

  return (
    <>
      {user && <meta name="csrf-token" content={user.csrfToken} />}
      <header className="sticky top-0 z-30 h-16 border-b border-[#e7e5ee] bg-white print:hidden">
        <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <Mark size={30} />
            <span className="truncate text-[16px] font-bold text-[#2c2935]">
              {settings.companyName} <span className="font-semibold text-[#8b8996]">Vending</span>
            </span>
          </Link>
          <div className="flex items-center gap-1">
            {admin && (
              <nav aria-label="Admin" className="mr-1 hidden items-center gap-0.5 sm:flex">
                <Link href="/products" className={link}>
                  Products
                </Link>
                <Link href="/businesses" className={link}>
                  Businesses
                </Link>
                <Link href="/leads" className={link}>
                  Leads
                </Link>
                <Link href="/settings" className={link}>
                  Settings
                </Link>
                <Link href="/users" className={link}>
                  Users
                </Link>
              </nav>
            )}
            {user ? (
              <UserMenu email={user.email} name={user.name} role={user.role} admin={admin} />
            ) : (
              <Link href="/login" className="rounded-[12px] bg-[#8f55e5] px-4 py-2 text-[14px] font-bold text-white hover:brightness-105">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1320px] px-4 pt-2 pb-16 sm:px-6">{children}</main>
    </>
  );
}
