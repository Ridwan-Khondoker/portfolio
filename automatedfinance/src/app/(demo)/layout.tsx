import Link from 'next/link';
import { MotionConfig } from 'motion/react';
import { Mark } from '@/components/Mark';
import { MonotoneSwitch } from '@/components/shell/MonotoneSwitch';
import { BackToTop } from '@/components/motion/BackToTop';
import { ScrollProgress } from '@/components/motion/ScrollProgress';
import { ToastProvider } from '@/components/ui/Toast';
import { DEMO_COMPANY } from '@/lib/demo/data';

// The public sample dashboard: the real dashboard's layout and widgets with generated data. It reads no session
// and no database; the only way into the real data is the sign-in page.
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
              <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-gold-soft px-2.5 py-0.5 text-[12px] font-semibold text-gold sm:inline-flex">
                Sample data
              </span>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <MonotoneSwitch />
              <Link href="/login" className="press inline-flex items-center rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-on-ink hover:bg-ink/85">
                Sign in
              </Link>
            </div>
          </div>
          <ScrollProgress />
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-[1480px] px-4 pt-6 pb-24 outline-none sm:px-6">
          <div role="note" className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[16px] border border-hairline bg-gold-soft px-4 py-3">
            <p className="min-w-[16rem] flex-1 text-[13.5px] leading-relaxed text-ink">
              <strong className="font-semibold">This is a demo with made-up numbers.</strong>{' '}
              <span className="text-body">
                {DEMO_COMPANY} and its businesses are fictional. Try the filters, rearrange the cards or mark a payment paid: nothing is saved. Invited users sign in to see their real
                figures.
              </span>
            </p>
            <Link href="/login" className="press shrink-0 rounded-full border border-line bg-paper px-3 py-1.5 text-[12.5px] font-semibold text-ink hover:bg-kraft">
              Sign in to your workspace
            </Link>
          </div>
          {children}
        </main>
        <BackToTop />
      </ToastProvider>
    </MotionConfig>
  );
}
