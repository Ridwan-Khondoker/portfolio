/**
 * Small square mark: a ledger glyph on a tile. Happy To Deliver yellow in Neon; black and white in Monotone.
 * Its four bars rise once on load and bounce when a link around the mark is hovered or focused (globals.css).
 */
const BARS = ['M10.5 19V14', 'M15 19V10', 'M19.5 19v-6.5', 'M24 19v-3'];

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--color-mark)" />
      <g stroke="var(--color-mark-ink)" strokeWidth="2.4" strokeLinecap="round">
        <path d="M9 22.5h14" />
        {BARS.map((d, i) => (
          // The group rises once; the bar inside bounces on hover. Separate elements, so neither restarts the other.
          <g key={d} className="mark-bar-in" style={{ ['--b' as string]: i }}>
            <path d={d} className="mark-bar" />
          </g>
        ))}
      </g>
    </svg>
  );
}
