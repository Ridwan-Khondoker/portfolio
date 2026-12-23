import Link from 'next/link';
import { MotionConfig } from 'motion/react';
import { Mark } from '@/components/Mark';
import { MonotoneSwitch } from '@/components/shell/MonotoneSwitch';
import { BackToTop } from '@/components/motion/BackToTop';
import { ScrollProgress } from '@/components/motion/ScrollProgress';
import { ToastProvider } from '@/components/ui/Toast';
import { DEMO_COMPANY } from '@/lib/demo/data';

// The public sample dashboard: the real dashboard's layout and widgets with generated data. It reads no session
// and no database; the only way into the real data is the sign-in page, for the invited team. The hero says what
// the sample is (DashboardHero, demoCompany).
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <a href="#main" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-on-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <header className="sticky top-0 z-30 border-b border-hairline bg-bar backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1480px] items-center gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Mark size={30} />
              <span className="truncate text-[15px] font-semibold text-ink">
                {DEMO_COMPANY} <span className="hidden font-normal text-muted min-[420px]:inline">Finance</span>
              </span>
              <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-paper px-2.5 py-0.5 text-[12px] font-semibold text-body sm:inline-flex">
                Sample data
              </span>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <MonotoneSwitch />
              <Link href="/login" className="press inline-flex items-center rounded-full bg-ink px-3 py-2 text-[13px] font-semibold whitespace-nowrap text-on-ink hover:bg-ink/85 sm:px-4">
                Team sign in
              </Link>
            </div>
          </div>
          <ScrollProgress />
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-[1480px] px-4 pt-6 pb-24 outline-none sm:px-6">
          {children}
        </main>
        <BackToTop />
      </ToastProvider>
    </MotionConfig>
  );
}
