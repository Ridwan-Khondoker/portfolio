import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { parseTheme, THEME_CHROME, THEME_COOKIE } from '@/lib/theme';
import { ThemeSeed } from '@/lib/client/theme';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Automated Finance', template: '%s · Automated Finance' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

async function look() {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

// The browser chrome follows the chosen look (not the device setting); the switch updates it in place.
export async function generateViewport(): Promise<Viewport> {
  return { themeColor: THEME_CHROME[await look()], width: 'device-width', initialScale: 1 };
}

// Every page is rendered per request: data is private and the CSP nonce is per request.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = await look();
  return (
    <html lang="en" className={theme === 'neon' ? 'dark' : undefined} data-theme={theme}>
      <body className="min-h-dvh antialiased">
        <ThemeSeed theme={theme}>{children}</ThemeSeed>
      </body>
    </html>
  );
}
