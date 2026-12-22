import type { Metadata } from 'next';
import { Mark } from '@/components/Mark';
import { NotFound } from '@/components/NotFound';

export const metadata: Metadata = { title: 'Page not found' };

// An address that matches no page. It renders under the root layout only (no top bar), so it is framed like the sign-in
// page. Signed-out visitors don't reach it: the proxy sends any unknown address to sign in first. The link goes to /,
// which is the dashboard when signed in and the sample dashboard when not.
export default function RootNotFound() {
  return (
    <main className="flex min-h-dvh items-start justify-center bg-canvas px-4 py-10 sm:items-center">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex items-center gap-3">
          <Mark size={36} />
          <p className="font-display text-lg font-semibold text-ink">Automated Finance</p>
        </div>
        <NotFound />
      </div>
    </main>
  );
}
