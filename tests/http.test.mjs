import test from 'node:test';
import assert from 'node:assert/strict';
import { validLocalRead, validLocalWrite } from '../src/server/data/request-guard.ts';
import path from 'node:path';
import Database from 'better-sqlite3';
import { readJsonBody } from '../src/server/http.ts';
import { csrfToken, migrate } from '../src/server/db/feed-database.ts';
import { POST } from '../src/app/api/data/refresh/route.ts';
import { withTestDatabase } from './helpers/database.mjs';

test('local request guards reject malformed hosts without throwing and retain distinct read/write origin rules', () => {
  const request = (headers = {}) => new Request('http://127.0.0.1:3000/api', { headers });
  for (const host of ['[', 'evil.test', '127.0.0.1:invalid']) {
    assert.equal(validLocalRead(request({ host })), false);
    assert.equal(validLocalWrite(request({ host }), 'token'), false);
  }
  assert.equal(validLocalRead(request()), true);
  assert.equal(validLocalWrite(request(), 'token'), false);
  const headers = { origin: 'http://127.0.0.1:3000', 'x-northstar-token': 'token' };
  assert.equal(validLocalWrite(request(headers), 'token'), true);
  assert.equal(validLocalWrite(request(headers), 'other'), false);
  assert.equal(validLocalRead(request({ ...headers, 'sec-fetch-site': 'none' })), true);
  assert.equal(validLocalWrite(request({ ...headers, 'sec-fetch-site': 'none' }), 'token'), false);
});

function streamedRequest(headers = {}) {
  let cancelled = false;
  let pulls = 0;
  const stream = new ReadableStream(
    {
      pull(controller) {
        pulls++;
        controller.enqueue(new Uint8Array(300).fill(32));
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return {
    request: new Request('http://localhost/api/data/refresh', {
      method: 'POST',
      body: stream,
      duplex: 'half',
      headers,
    }),
    state: () => ({ cancelled, pulls, locked: stream.locked }),
  };
}

test('JSON byte limits cancel oversized streaming bodies without reading the full request', async () => {
  for (const headers of [{}, { 'content-length': '1' }, { 'content-length': '600' }]) {
    const { request, state } = streamedRequest(headers);
    const input = await readJsonBody(request, 512, '请求过大。');
    assert.equal(input.response.status, 413);
    assert.equal((await input.response.json()).error.code, 'INVALID_REQUEST');
    assert.equal(state().cancelled, true);
    assert.equal(state().locked, false);
    assert.ok(state().pulls <= 2);
  }
});

test('JSON parsing handles exact UTF-8 byte limits and rejects invalid or missing input', async () => {
  const body = JSON.stringify({ text: '中' });
  const request = () => new Request('http://localhost/api', { method: 'POST', body });
  const length = Buffer.byteLength(body);
  assert.deepEqual((await readJsonBody(request(), length, '过大')).body, { text: '中' });
  assert.equal((await readJsonBody(request(), length - 1, '过大')).response.status, 413);
  await assert.rejects(readJsonBody(new Request('http://localhost/api'), 512, '过大'), SyntaxError);
  await assert.rejects(
    readJsonBody(
      new Request('http://localhost/api', {
        method: 'POST',
        body: '{',
      }),
      512,
      '过大',
    ),
    SyntaxError,
  );
});

test('refresh rejects an oversized chunked body before registering work', async () => {
  await withTestDatabase(async (_, directory) => {
    const previous = process.env.NORTHSTAR_DATA_DIR;
    const db = new Database(path.join(directory, 'northstar.sqlite'));
    try {
      process.env.NORTHSTAR_DATA_DIR = directory;
      migrate(db);
      const { request } = streamedRequest({
        origin: 'http://localhost',
        'x-northstar-token': csrfToken(db),
      });
      const response = await POST(request);
      assert.equal(response.status, 413);
      assert.equal(db.prepare('SELECT count(*) AS n FROM feed_refresh_requests').get().n, 0);
      assert.equal(
        db.prepare("SELECT value FROM feed_meta WHERE key='worker_heartbeat'").get(),
        undefined,
      );
    } finally {
      db.close();
      if (previous === undefined) delete process.env.NORTHSTAR_DATA_DIR;
      else process.env.NORTHSTAR_DATA_DIR = previous;
    }
  });
});
