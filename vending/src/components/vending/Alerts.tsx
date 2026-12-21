// Vending › Alerts (vending/alerts.blade.php). Read-only: alerts open and close themselves as the problems come and go.
import Link from 'next/link';
import type { AlertsData } from '@/lib/server/views';
import { ago, at, severityClass, severityLabel } from './format';
import { go, href, type VState } from './state';

export function Alerts({ data, s, tz }: { data: AlertsData; s: VState; tz: string }) {
  const list = s.alertsView === 'resolved' ? data.resolved : data.open;
  return (
    <>
      <div className="hb-bar" style={{ marginBottom: '1rem' }}>
        <div className="hb-seg" role="group" aria-label="Alerts">
          <Link href={href(s, { alertsView: 'open' })} aria-pressed={s.alertsView !== 'resolved'}>
            Open ({data.open.length})
          </Link>
          <Link href={href(s, { alertsView: 'resolved' })} aria-pressed={s.alertsView === 'resolved'}>
            Resolved
          </Link>
        </div>
      </div>

      {list.length ? (
        list.map((a) => (
          <div className="hb-card vd-section" key={a.id}>
            <div>
              <span className={`hb-badge ${severityClass(a.severity)}`}>{severityLabel(a.severity)}</span>{' '}
              <span className="pb-sub" style={{ fontSize: '.8rem' }}>
                {a.typeLabel}
              </span>
              {a.acknowledgedAt && !a.resolvedAt && (
                <span className="pb-sub" style={{ fontSize: '.8rem' }}>
                  {' '}
                  · being handled by {a.acknowledgedBy}
                </span>
              )}
            </div>
            <div style={{ marginTop: '.3rem' }}>
              {a.machineId ? (
                <Link className="vd-link" href={go.machine(s, a.machineId)}>
                  {a.title}
                </Link>
              ) : (
                <strong>{a.title}</strong>
              )}
            </div>
            {a.detail && (
              <p className="pb-sub" style={{ margin: '.25rem 0 0', fontSize: '.9rem' }}>
                {a.detail}
              </p>
            )}
            {a.items.length > 0 && (
              <ul className="vd-items">
                {a.items.map((i, n) => (
                  <li key={n} className="hb-badge hb-badge--soft">
                    {i.name}: {i.stock}
                    {i.par !== null && <> / par {i.par}</>}
                  </li>
                ))}
              </ul>
            )}
            <div className="pb-sub" style={{ fontSize: '.8rem', marginTop: '.4rem' }}>
              Opened {at(a.openedAt, tz)}
              {a.resolvedAt ? <> · resolved {at(a.resolvedAt, tz)}</> : <> · {ago(a.openedAt)} · still true at {at(a.lastSeenAt, tz)}</>}
            </div>
          </div>
        ))
      ) : (
        <div className="hb-card hb-empty" style={{ padding: '2rem' }}>
          {s.alertsView === 'resolved' ? 'Nothing resolved yet.' : 'Nothing needs attention.'}
        </div>
      )}
    </>
  );
}
