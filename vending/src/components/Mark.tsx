/** Small square mark: HTD yellow tile with an ink vending-machine glyph. */
export function Mark({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  const ink = inverted ? '#FACC15' : '#161513';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill={inverted ? '#161513' : '#FACC15'} />
      <rect x="9" y="6.5" width="14" height="19" rx="2" fill="none" stroke={ink} strokeWidth="2.2" />
      <path d="M12 11h5M12 15h5M12 19h5M20.5 11v2M20.5 16v1.5M12 22.5h8" stroke={ink} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
