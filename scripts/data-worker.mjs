import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { openMarketDatabase } from '../src/server/db/feed-database.ts';
import { heartbeat } from '../src/server/db/feed-jobs.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { workOnce } from '../src/server/data/worker.ts';
import { localIssue } from '../src/server/diagnostics.ts';
import { configureNetworkProxy } from './network-proxy.mjs';
import { readDataDiagnostics } from '../src/server/data-diagnostics.ts';
import { recordRuntimeSample, observationIntervalMs } from './runtime-observation.mjs';

// A child of the app exits on IPC disconnect, including forced Windows shutdown.
if (process.send) process.on('disconnect', () => process.exit(0));
const once = process.argv.includes('--once');
try {
  await configureNetworkProxy();
  const db = openMarketDatabase(),
    owner = randomUUID();
  // Keep routine quote writes from retaining the default ~4 MiB WAL window.
  db.pragma('wal_autocheckpoint = 256');
  // Publish this process's first heartbeat immediately, then throttle idle writes.
  heartbeat(db);
  let stopping = false;
  let observedAt = 0;
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => {
      stopping = true;
    });
  try {
    do {
      const worked = await workOnce(db, owner);
      if (!once && Date.now() - observedAt >= observationIntervalMs) {
        observedAt = Date.now();
        try {
          await recordRuntimeSample(
            path.join(path.dirname(db.name), 'runtime-observation'),
            readDataDiagnostics(db),
            owner,
          );
        } catch {
          // Observation output must never stop quote collection or change its schedule.
          console.error('[Northstar] Runtime checkpoint unavailable; quote collection continues.');
        }
      }
      if (!worked && once) break;
      if (!worked) await delay(2000);
    } while (!stopping);
    if (once) {
      const result = guideDashboard(db);
      console.log(
        JSON.stringify(
          {
            observations: result.observation_count,
            jobs: result.jobs.map(({ id, state, error }) => ({ id, state, error })),
          },
          null,
          2,
        ),
      );
      if (result.jobs.some((job) => job.state === 'failed')) process.exitCode = 1;
    }
  } finally {
    db.close();
  }
} catch (error) {
  const issue = localIssue(error);
  if (process.send) process.send({ type: 'fatal', issue });
  else console.error(`[Northstar] Data worker: ${issue}. Check local configuration and storage.`);
  process.exitCode = 1;
}
