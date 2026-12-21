'use client';

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { THEME_COOKIE, type Theme } from '@/lib/theme';
import { CHART_DARK, CHART_LIGHT, type ChartColors } from '@/lib/palette';

const ServerTheme = createContext<Theme>('light');

/** Seeds the theme the server rendered, so the first client render (and its charts) matches it. */
export function ThemeSeed({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <ServerTheme.Provider value={theme}>{children}</ServerTheme.Provider>;
}

function current(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => obs.disconnect();
}

/** The theme currently on <html>; re-renders when the toggle flips it. */
export function useTheme(): Theme {
  const seed = useContext(ServerTheme);
  return useSyncExternalStore(subscribe, current, () => seed);
}

export function useChartColors(): ChartColors {
  return useTheme() === 'dark' ? CHART_DARK : CHART_LIGHT;
}

export function setTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.theme = theme;
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Strict${secure}`;
}
