import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { openFeedDatabase } from '../src/server/db/feeds.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { workOnce } from '../src/server/data/worker.ts';

// A child of the app exits on IPC disconnect, including forced Windows shutdown.
if (process.send) process.on('disconnect', () => process.exit(0));
const once = process.argv.includes('--once');
const db = openFeedDatabase(),
  owner = randomUUID();
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    stopping = true;
  });
try {
  do {
    const worked = await workOnce(db, owner);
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
