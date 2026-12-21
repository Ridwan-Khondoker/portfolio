import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import { ThemeSeed } from '@/lib/client/theme';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Automated Finance', template: '%s · Automated Finance' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#EDEDEB' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0B0C' },
  ],
  width: 'device-width',
  initialScale: 1,
};

// Every page is rendered per request: data is private and the CSP nonce is per request.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" className={theme === 'dark' ? 'dark' : undefined} data-theme={theme}>
      <body className="min-h-dvh antialiased">
        <ThemeSeed theme={theme}>{children}</ThemeSeed>
      </body>
    </html>
  );
}
