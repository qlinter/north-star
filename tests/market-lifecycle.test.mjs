import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Database from 'better-sqlite3';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate, prepareMarketDatabase } from '../src/server/db/feed-database.ts';
import { guideDashboard } from '../src/server/db/feeds.ts';
import { feedAssets } from '../src/config/market-catalog.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const fetchFixture = new URL('./fixtures/market-fetch.mjs', import.meta.url).href;
const worker = fileURLToPath(new URL('../scripts/data-worker.mjs', import.meta.url));

function runWorker(directory, mode) {
  return spawnSync(
    process.execPath,
    ['--conditions=react-server', '--import', fetchFixture, worker, '--once'],
    {
      cwd: root,
      env: {
        ...process.env,
        NODE_OPTIONS: '',
        NORTHSTAR_DATA_DIR: directory,
        NORTHSTAR_TEST_FEED_MODE: mode,
        COINMARKETCAP_API_KEY: '',
        COINGECKO_DEMO_API_KEY: '',
      },
      encoding: 'utf8',
      timeout: 20000,
      windowsHide: true,
    },
  );
}

test('isolated worker restart keeps cached quotes after source failure', async () => {
  await withTestDatabase((_, directory) => {
    const market = new Database(path.join(directory, 'northstar.sqlite'));
    try {
      migrate(market);
    } finally {
      market.close();
    }
    const online = runWorker(directory, 'online');
    assert.ifError(online.error);
    assert.ok([0, 1].includes(online.status), online.stderr);
    const reopened = new Database(path.join(directory, 'northstar.sqlite'));
    try {
      prepareMarketDatabase(reopened);
      const values = guideDashboard(reopened).values.filter(
        (value) => value.metric === 'price' && value.value === '123',
      );
      assert.equal(values.length, feedAssets.length, online.stdout + online.stderr);
      const ids = values.map((value) => value.observation_id);
      // Make both jobs due again inside this disposable database. This forces
      // the restart to encounter an upstream outage rather than skip the poll.
      reopened.prepare("DELETE FROM feed_meta WHERE key LIKE 'source_after:%'").run();
      reopened
        .prepare(
          "UPDATE feed_jobs SET next_run='1970-01-01T00:00:00.000Z' WHERE id IN ('cmc-quotes', 'cg-quotes')",
        )
        .run();
      const offline = runWorker(directory, 'offline');
      assert.ifError(offline.error);
      assert.equal(offline.status, 1, offline.stderr);
      const after = guideDashboard(reopened);
      assert.deepEqual(
        after.values
          .filter((value) => value.metric === 'price' && value.value === '123')
          .map((value) => value.observation_id),
        ids,
      );
      assert.equal(
        after.jobs.some((job) => job.state === 'failed'),
        true,
      );
    } finally {
      reopened.close();
    }
  });
});
