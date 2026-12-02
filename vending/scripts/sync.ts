// npm run sync [-- live|stock|full|alerts]: run one sync now (default: full) and re-evaluate alerts.
// `alerts` only re-evaluates the alert rules against what's already in the database.
import { prisma } from '../src/lib/db';
import { runSync, type SyncKind } from '../src/lib/server/sync';
import { evaluateAlerts } from '../src/lib/server/alerts';

const kind = (['live', 'stock', 'full'].find((k) => process.argv.includes(k)) ?? 'full') as SyncKind;
const t0 = Date.now();
const onlyAlerts = process.argv.includes('alerts');
(onlyAlerts ? Promise.resolve({ ok: true } as Awaited<ReturnType<typeof runSync>>) : runSync(kind, 'cli'))
  .then(async (r) => {
    if (!onlyAlerts) console.log(JSON.stringify({ kind, seconds: Math.round((Date.now() - t0) / 1000), ...r }, null, 2));
    if (r.ok) console.log('alerts:', JSON.stringify(await evaluateAlerts()));
    if (!r.ok) process.exitCode = 1;
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
