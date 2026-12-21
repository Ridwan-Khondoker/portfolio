'use client';

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { LEGACY_THEME_COOKIE, THEME_CHROME, THEME_COOKIE, type Theme } from '@/lib/theme';
import { CHART_MONO, CHART_NEON, type ChartColors } from '@/lib/palette';

const ServerTheme = createContext<Theme>('neon');

/** Seeds the look the server rendered, so the first client render (and its charts) matches it. */
export function ThemeSeed({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <ServerTheme.Provider value={theme}>{children}</ServerTheme.Provider>;
}

function current(): Theme {
  return document.documentElement.classList.contains('dark') ? 'neon' : 'mono';
}

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => obs.disconnect();
}

/** The look currently on <html>; re-renders when the switch flips it. */
export function useTheme(): Theme {
  const seed = useContext(ServerTheme);
  return useSyncExternalStore(subscribe, current, () => seed);
}

export function useChartColors(): ChartColors {
  return useTheme() === 'neon' ? CHART_NEON : CHART_MONO;
}

export function setTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'neon');
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_CHROME[theme]);
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Strict${secure}`;
  document.cookie = `${LEGACY_THEME_COOKIE}=; Path=/; Max-Age=0; SameSite=Strict${secure}`;
}
