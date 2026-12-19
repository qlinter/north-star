import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { openMarketDatabase } from '../src/server/db/feed-database.ts';
import Database from 'better-sqlite3';
import { withTestDatabase } from './helpers/database.mjs';
import { GET } from '../src/app/api/health/route.ts';

test('health endpoint distinguishes readable storage from an unusable data directory', async () => {
  await withTestDatabase(async (db, directory) => {
    const previous = process.env.NORTHSTAR_DATA_DIR;
    try {
      process.env.NORTHSTAR_DATA_DIR = directory;
      const cold = GET(new Request('http://localhost/api/health'));
      assert.equal(cold.status, 503);
      assert.equal((await cold.json()).storage.state, 'not_initialized');
      assert.equal(existsSync(path.join(directory, 'northstar.sqlite')), false);
      openMarketDatabase().close();
      const ready = GET(new Request('http://localhost/api/health'));
      assert.equal(ready.status, 200);
      assert.equal((await ready.json()).storage.state, 'ready');

      const cache = new Database(path.join(directory, 'northstar.sqlite'));
      try {
        cache.exec('DROP TABLE feed_jobs');
      } finally {
        cache.close();
      }
      const incomplete = GET(new Request('http://localhost/api/health'));
      assert.equal(incomplete.status, 503);
      assert.equal((await incomplete.json()).storage.issue, 'SCHEMA_INCOMPLETE');

      process.env.NORTHSTAR_DATA_DIR = db.name;
      const failed = GET(new Request('http://localhost/api/health'));
      assert.equal(failed.status, 503);
      const health = await failed.json();
      assert.equal(health.storage.state, 'unavailable');
      assert.equal(health.storage.issue, 'DATABASE_UNAVAILABLE');
      assert.equal(JSON.stringify(health).includes(directory), false);
    } finally {
      if (previous === undefined) delete process.env.NORTHSTAR_DATA_DIR;
      else process.env.NORTHSTAR_DATA_DIR = previous;
    }
  });
});

test('an invalid inactive model configuration does not take the quote cache offline', async () => {
  await withTestDatabase(async (_, directory) => {
    const previous = {
      NORTHSTAR_DATA_DIR: process.env.NORTHSTAR_DATA_DIR,
      DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL,
    };
    try {
      process.env.NORTHSTAR_DATA_DIR = directory;
      process.env.DEEPSEEK_BASE_URL = 'https://example.com';
      openMarketDatabase().close();
      const response = GET(new Request('http://localhost/api/health'));
      const health = await response.json();
      assert.equal(response.status, 200);
      assert.equal(health.storage.state, 'ready');
      assert.equal('model' in health, false);
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
