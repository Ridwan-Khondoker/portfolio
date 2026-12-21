// Two looks, one class on <html>:
//   Neon (the default): the black theme with every colour (the `dark` class).
//   Monotone: white, black and greys only (no class).
// The choice is remembered in a plain (non-secret) cookie so the server renders it on the first paint and nothing
// flashes.
export type Theme = 'neon' | 'mono';
export const THEME_COOKIE = 'af_look';
/** The cookie from before the looks were named (light / dark). Its value is ignored and it is cleared on the next switch. */
export const LEGACY_THEME_COOKIE = 'af_theme';

/** The browser chrome colour (mobile address bar) for each look: the page canvas. */
export const THEME_CHROME: Record<Theme, string> = { neon: '#0B0B0C', mono: '#FFFFFF' };

export function parseTheme(value: string | undefined | null): Theme {
  return value === 'mono' ? 'mono' : 'neon';
}
