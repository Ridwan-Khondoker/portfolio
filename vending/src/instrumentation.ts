// In-app scheduler (the app runs as one long-lived Node server on Railway). Every minute: run whichever Haha sync is
// due (live every 2 min, stock every 10 min, full every 6 h), re-evaluate alerts, and send the daily summary when it's
// time. A lease row in the database keeps two instances (or the CLI) from syncing at once.
// `npm run sync` runs the same thing by hand.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.DISABLE_SCHEDULER === '1') return;
  const { syncDue, pruneLogs } = await import('./lib/server/sync');
  const { evaluateAlerts, maybeSendDigest } = await import('./lib/server/alerts');
  const { hahaConfigured } = await import('./lib/haha/client');
  if (!hahaConfigured()) {
    console.warn('[sync] HAHA_APP_KEY / HAHA_APP_SECRET not set: the scheduler is off.');
    return;
  }
  let busy = false;
  let ticks = 0;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await syncDue();
      if (r.ran) {
        const res = r.result;
        if (res?.ok) console.log(`[sync] ${r.ran} ok${res.message ? ` (${res.message})` : ''}`);
        else console.error(`[sync] ${r.ran} ${res?.skipped ? `skipped: ${res.skipped}` : `failed: ${res?.message}`}`);
      }
      // Alerts re-evaluate every minute even without a sync (e.g. an "offline for 15 min" threshold passing).
      const a = await evaluateAlerts();
      if (a.opened || a.resolved) console.log(`[alerts] opened ${a.opened}, resolved ${a.resolved}, open ${a.open}`);
      if (await maybeSendDigest()) console.log('[alerts] daily summary sent');
      if (++ticks % 1440 === 1) await pruneLogs();
    } catch (err) {
      console.error('[sync] tick failed:', (err as Error).message);
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 20_000);
  setInterval(tick, 60_000).unref();
}
