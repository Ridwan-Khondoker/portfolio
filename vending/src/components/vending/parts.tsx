// Small pieces every tab uses, ported from the kit's vending.blade.php helpers and vending/bars.blade.php.
import type { ReactNode } from 'react';
import { SafeImg } from './SafeImg';


export function Online({ on }: { on: boolean }) {
  return <span className={`hb-badge ${on ? 'hb-badge--good' : 'hb-badge--bad'}`}>{on ? 'Online' : 'Offline'}</span>;
}

export function Tile({ label, value, hint }: { label: ReactNode; value: ReactNode; hint: ReactNode }) {
  return (
    <div className="hb-card vd-tile">
      <div className="pb-sub" style={{ fontSize: '.8rem' }}>
        {label}
      </div>
      <div className="vd-tile__value">{value}</div>
      <div className="pb-sub" style={{ fontSize: '.75rem' }}>
        {hint}
      </div>
    </div>
  );
}

export function Pic({ image }: { image: string | null | undefined }) {
  return <span className="vs-pic">{image ? <SafeImg src={image} /> : null}</span>;
}

export function Thumb({ image }: { image: string | null | undefined }) {
  return image ? <SafeImg className="vd-thumb" src={image} /> : null;
}

/** Stock on the shelf as a badge: "Count off (−3)" below zero, red empty, amber at or below par, green above. */
export function StockCount({ stock, par }: { stock: number; par: number }) {
  if (stock < 0)
    return (
      <span className="hb-badge hb-badge--mute" title="Haha's count is below zero: recount at the next visit">
        Count off ({stock})
      </span>
    );
  const cls = stock === 0 ? 'hb-badge--bad' : stock <= par ? 'hb-badge--warn' : 'hb-badge--good';
  return <span className={`hb-badge ${cls}`}>{stock}</span>;
}

/** The SVG bar chart (vending/bars.blade.php): bars, sparse labels, and a hidden table for screen readers. */
export function Bars({ id, title, points, format }: { id: string; title: string; points: { label: string; value: number }[]; format: (v: number) => string }) {
  if (!points.length) return <div className="hb-empty">Nothing in this period.</div>;
  const peak = Math.max(1, ...points.map((p) => Number(p.value)));
  const bar = 100 / Math.max(1, points.length);
  const chartH = 160;
  const every = Math.ceil(points.length / 12);
  return (
    <>
      <svg className="vd-chart" viewBox={`0 0 100 ${chartH + 4}`} preserveAspectRatio="none" role="img" aria-labelledby={`${id}-title`} aria-describedby={`${id}-table`}>
        <title id={`${id}-title`}>{title}</title>
        {points.map((p, i) => {
          const h = (chartH * Number(p.value)) / peak;
          return (
            <rect key={i} x={i * bar + bar * 0.15} y={chartH - h} width={bar * 0.7} height={h} fill="var(--hb-primary)">
              <title>{`${p.label}: ${format(p.value)}`}</title>
            </rect>
          );
        })}
        <line x1="0" y1={chartH} x2="100" y2={chartH} stroke="var(--hb-line)" strokeWidth=".5" />
      </svg>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${points.length}, 1fr)`, fontSize: '.7rem', textAlign: 'center' }} className="pb-sub" aria-hidden="true">
        {points.map((p, i) => (
          <span key={i}>{points.length > 16 && i % every !== 0 ? '' : p.label}</span>
        ))}
      </div>
      <table id={`${id}-table`} className="pb-caption">
        <caption>{title}</caption>
        <tbody>
          {points.map((p, i) => (
            <tr key={i}>
              <td>{p.label}</td>
              <td>{format(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
