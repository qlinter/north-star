import test from 'node:test';
import assert from 'node:assert/strict';
import { validLocalRead, validLocalWrite } from '../src/server/data/request-guard.ts';
import { readLimitedBody } from '../src/server/limited-body.ts';
import { readJsonBody } from '../src/server/http.ts';
import { csrfToken, migrate } from '../src/server/db/feed-database.ts';
import { POST } from '../src/app/api/data/refresh/route.ts';
import { withAppDatabase } from './helpers/database.mjs';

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
  await withAppDatabase(async (db) => {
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
  });
});

test('paused refresh validates the token without registering requests, rescheduling jobs or starting a worker', async () => {
  await withAppDatabase(
    async (db) => {
      migrate(db);
      db.exec("UPDATE feed_jobs SET state='failed',next_run='2099-01-01T00:00:00.000Z'");
      const jobs = () => db.prepare('SELECT * FROM feed_jobs').all();
      const before = jobs();
      const post = (token) =>
        POST(
          new Request('http://localhost/api/data/refresh', {
            method: 'POST',
            headers: { origin: 'http://localhost', 'x-northstar-token': token },
            body: JSON.stringify({ request_id: crypto.randomUUID() }),
          }),
        );
      assert.equal((await post('invalid')).status, 403);
      const res = await post(csrfToken(db));
      assert.equal(res.status, 200);
      const result = await res.json();
      assert.equal(result.paused, true);
      assert.equal(result.created, false);
      assert.deepEqual(jobs(), before);
      assert.equal(db.prepare('SELECT count(*) n FROM feed_refresh_requests').get().n, 0);
      assert.equal(
        db.prepare("SELECT value FROM feed_meta WHERE key='worker_heartbeat'").get(),
        undefined,
      );
    },
    { NORTHSTAR_DISABLE_WORKER: '1' },
  );
});
test('guard rejects malformed authorities and cross-site reads before opening storage', async () => {
  for (const host of [
    'localhost@localhost',
    'localhost/path',
    'localhost#fragment',
    '[::1]@localhost',
  ])
    assert.equal(validLocalRead(new Request('http://localhost/', { headers: { host } })), false);
  for (const route of [
    'health',
    'assets/quotes',
    'assets/[id]/supply',
    'diagnostics',
    'news',
    'dashboard',
    'datasets/[id]',
    'history/btc/[id]',
    'research/notes',
    'research/notes/[id]',
    'assets/[id]/layout',
  ]) {
    const { GET } = await import('../src/app/api/' + route + '/route.ts');
    const req = new Request('http://localhost/api/' + route, {
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    const res = await GET(req);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, 'INVALID_REQUEST');
  }
});

test('write endpoints reject missing tokens without initializing the database', async () => {
  await withAppDatabase(async (db) => {
    for (const route of [
      'data/refresh',
      'storage/backup',
      'datasets',
      'history/btc',
      'research/notes',
      'assets/[id]/layout',
    ]) {
      const method = route.endsWith('layout') ? 'PUT' : 'POST';
      const handler = (await import('../src/app/api/' + route + '/route.ts'))[method];
      const request = new Request('http://localhost/api/' + route, {
        method,
        headers: { origin: 'http://localhost' },
      });
      const response = await handler(request, { params: Promise.resolve({ id: 'btc' }) });
      assert.equal(response.status, 403, route);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    }
    assert.equal(db.pragma('user_version', { simple: true }), 0);
    assert.deepEqual(db.prepare('SELECT name FROM sqlite_master').all(), []);
  });
});

test('journal and layout share request validation but keep their own byte limits', async () => {
  await withAppDatabase(async (db) => {
    migrate(db);
    for (const [route, limit, method] of [
      ['datasets', 512 * 1024, 'POST'],
      ['research/notes', 512 * 1024, 'POST'],
      ['history/btc', 512 * 1024, 'POST'],
      ['assets/[id]/layout', 32 * 1024, 'PUT'],
    ]) {
      const handler = (await import('../src/app/api/' + route + '/route.ts'))[method];
      for (const [length, status] of [
        [limit, 400],
        [limit + 1, 413],
      ]) {
        const request = new Request('http://localhost/api/' + route, {
          method,
          body: ' '.repeat(length),
          headers: { origin: 'http://localhost', 'x-northstar-token': csrfToken(db) },
        });
        const response = await handler(request, { params: Promise.resolve({ id: 'btc' }) });
        assert.equal(response.status, status, route);
        assert.equal((await response.json()).error.code, 'INVALID_REQUEST');
      }
    }
  });
});

test('bounded reads release the stream after a read error and cancel a nonempty backup payload', async () => {
  const stream = new ReadableStream({
    pull(c) {
      c.error(new Error('interrupted'));
    },
  });
  await assert.rejects(readLimitedBody(stream, 10), /interrupted/);
  assert.equal(stream.locked, false);
  const { request, state } = streamedRequest();
  assert.equal(await readLimitedBody(request.body, 0), null);
  assert.deepEqual(state(), { cancelled: true, pulls: 1, locked: false });
});
