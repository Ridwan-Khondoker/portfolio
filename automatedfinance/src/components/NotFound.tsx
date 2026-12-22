import Link from 'next/link';

/**
 * The "page not found" card, shared by both 404 boundaries (src/app/not-found.tsx and src/app/(app)/not-found.tsx).
 * Role tokens and existing classes only: Next's built-in 404 page carries an inline <style> that the CSP blocks.
 */
export function NotFound({ className = '' }: { className?: string }) {
  return (
    <div className={`surface p-6 ${className}`}>
      <h1 className="text-[18px] font-semibold text-ink">Page not found</h1>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-body">The address may be mistyped, or what it pointed to no longer exists.</p>
      <Link href="/" className="press mt-4 inline-flex rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-on-ink hover:bg-ink/85">
        Back to the dashboard
      </Link>
    </div>
  );
}
