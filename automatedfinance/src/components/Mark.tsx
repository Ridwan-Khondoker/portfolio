/** Small square mark: a ledger glyph on a tile. Happy To Deliver yellow in Neon; black and white in Monotone. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--color-mark)" />
      <path d="M9 22.5h14M10.5 19V14M15 19V10M19.5 19v-6.5M24 19v-3" stroke="var(--color-mark-ink)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
