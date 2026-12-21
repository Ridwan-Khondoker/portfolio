// Light / dark theme: one class on <html>, remembered in a plain (non-secret) cookie so the server renders the
// right theme on the first paint and nothing flashes.
export type Theme = 'light' | 'dark';
export const THEME_COOKIE = 'af_theme';

export function parseTheme(value: string | undefined | null): Theme {
  return value === 'dark' ? 'dark' : 'light';
}
