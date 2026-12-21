// Display formatting shared by server and client components (no decimal.js dependency).

const MINUS = '−';

export function fmtUsd(v: number | null | undefined, opts: { cents?: boolean; compact?: boolean } = {}): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const abs = Math.abs(v);
  if (opts.compact && abs >= 1000) {
    const s =
      abs >= 1_000_000
        ? `${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`
        : `${(abs / 1000).toFixed(abs >= 100_000 ? 0 : 1)}k`;
    return `${v < 0 ? MINUS : ''}$${s}`;
  }
  const str = abs.toLocaleString('en-US', { minimumFractionDigits: opts.cents ? 2 : 0, maximumFractionDigits: opts.cents ? 2 : 0 });
  return v < 0 ? `($${str})` : `$${str}`;
}

export function fmtPct(v: number | null | undefined, digits = 1, signed = false): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'n/a';
  const s = (v * 100).toFixed(digits) + '%';
  return signed && v > 0 ? `+${s}` : s.replace('-', MINUS);
}
