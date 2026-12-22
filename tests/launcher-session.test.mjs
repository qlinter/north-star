import assert from 'node:assert/strict';
import test from 'node:test';
import { browserSessions } from '../scripts/launcher-session.mjs';
import { GET } from '../src/app/launcher/session/route.ts';

test('shutdown starts only after the last connection and is cancelled by reload or tab handoff', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stop = t.mock.fn(() => true);
  const enter = browserSessions(stop);
  t.mock.timers.tick(120_000);
  assert.equal(stop.mock.callCount(), 0, 'no page has opened yet');
  const first = enter();
  const second = enter();
  first();
  first();
  t.mock.timers.tick(60_000);
  assert.equal(stop.mock.callCount(), 0, 'one browser is still connected');
  second();
  t.mock.timers.tick(9_999);
  const reloaded = enter();
  t.mock.timers.tick(60_000);
  assert.equal(stop.mock.callCount(), 0);
  reloaded();
  t.mock.timers.tick(9_999);
  assert.equal(stop.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(stop.mock.callCount(), 1);
});

test('a busy launcher defers shutdown and reopening cancels the retry', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stop = t.mock.fn(() => false);
  const enter = browserSessions(stop);
  enter()();
  t.mock.timers.tick(10_000);
  assert.equal(stop.mock.callCount(), 1);
  const close = enter();
  t.mock.timers.tick(20_000);
  assert.equal(stop.mock.callCount(), 1);
  close();
  t.mock.timers.tick(10_000);
  assert.equal(stop.mock.callCount(), 2);
});

const origin = 'http://127.0.0.1:3002';
function request(headers = {}, signal) {
  return new Request(origin + '/launcher/session', {
    headers: { accept: 'text/event-stream', 'sec-fetch-site': 'same-origin', ...headers },
    signal,
  });
}

test('manual servers disable sessions and nonlocal or ordinary requests cannot arm shutdown', (t) => {
  assert.equal(GET(request()).status, 204);
  const enter = t.mock.fn();
  globalThis.northstarBrowserConnected = enter;
  t.after(() => delete globalThis.northstarBrowserConnected);
  for (const headers of [
    { origin: 'http://127.0.0.1:3000' },
    { host: 'example.com' },
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'none' },
    { accept: 'text/html' },
  ]) {
    assert.equal(GET(request(headers)).status, 403);
  }
  assert.equal(GET(request({}, AbortSignal.abort())).status, 204);
  assert.equal(enter.mock.callCount(), 0);
});

test('browser aborts and cancelled streams both release their session', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const stop = t.mock.fn(() => true);
  globalThis.northstarBrowserConnected = browserSessions(stop);
  t.after(() => delete globalThis.northstarBrowserConnected);
  const controller = new AbortController();
  const first = GET(request({}, controller.signal));
  const second = GET(request());
  assert.equal(first.headers.get('content-type'), 'text/event-stream');
  const reader = second.body.getReader();
  assert.equal((await reader.read()).done, false);
  controller.abort();
  t.mock.timers.tick(15_000);
  assert.equal((await reader.read()).done, false);
  assert.equal(stop.mock.callCount(), 0);
  await reader.cancel();
  t.mock.timers.tick(10_000);
  assert.equal(stop.mock.callCount(), 1);
});
