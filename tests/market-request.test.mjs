import test from 'node:test';
import assert from 'node:assert/strict';
import { updateMarketData } from '../src/components/market/market-request.ts';

const snapshot = (state, value, next = '2026-10-14T11:05:00.000Z') => ({
  as_of: '2026-10-14T11:00:00.000Z',
  values: [{ value }],
  jobs: [{ state, next_run: next }],
});
const json = (dashboard) => Response.json({ dashboard, token: 'renewed-local-token' });

test('automatic and manual updates reacquire the token, show cache first, then accept completed work', async () => {
  const controller = new AbortController();
  const cached = snapshot('running', '1');
  const updated = snapshot('succeeded', '2');
  const accepted = [];
  const calls = [];
  const result = await updateMarketData(
    controller.signal,
    (data) => accepted.push(data),
    async (url, options) => {
      calls.push([url, options.method ?? 'GET']);
      if (url === '/api/data/refresh') {
        assert.equal(options.headers['x-northstar-token'], 'renewed-local-token');
        assert.match(JSON.parse(options.body).request_id, /^[a-f0-9-]{36}$/);
        return Response.json({ created: true }, { status: 202 });
      }
      return json(calls.length === 1 ? cached : updated);
    },
  );
  assert.deepEqual(calls, [
    ['/api/dashboard', 'GET'],
    ['/api/data/refresh', 'POST'],
    ['/api/dashboard', 'GET'],
  ]);
  assert.deepEqual(accepted, [cached, updated]);
  assert.deepEqual(result, { data: updated, pending: false });
});

test('a rejected update preserves already delivered cache and does not pretend to have new data', async () => {
  const cached = snapshot('failed', '1');
  const accepted = [];
  let calls = 0;
  await assert.rejects(
    updateMarketData(
      new AbortController().signal,
      (data) => accepted.push(data),
      async (url) => {
        calls++;
        return url === '/api/dashboard' ? json(cached) : Response.json({}, { status: 403 });
      },
    ),
    /更新登记失败/,
  );
  assert.deepEqual(accepted, [cached]);
  assert.equal(calls, 2);
});

test('leaving during pending collection cancels the wait and prevents later cache reads', async () => {
  const controller = new AbortController();
  const cached = snapshot('running', '1');
  let accepted = 0,
    calls = 0;
  await assert.rejects(
    updateMarketData(
      controller.signal,
      () => {
        if (++accepted === 2) controller.abort();
      },
      async (url) => {
        calls++;
        return url === '/api/dashboard' ? json(cached) : Response.json({}, { status: 202 });
      },
    ),
    { name: 'AbortError' },
  );
  assert.equal(calls, 3);
});

test('startup and manual refresh share one overall deadline including the initial read', async (t) => {
  const original = AbortSignal.timeout;
  let budget;
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    if (ms !== 45000) return original(ms);
    assert.equal(budget, undefined);
    budget = new AbortController();
    return budget.signal;
  });
  for (const startup of [false, true]) {
    budget = undefined;
    const cached = snapshot('running', '1');
    let calls = 0;
    const res = await updateMarketData(
      new AbortController().signal,
      () => {},
      async (_, options) => {
        assert.ok(budget);
        calls++;
        if (calls === 1) return json(cached);
        budget.abort();
        options.signal.throwIfAborted();
      },
      { startup },
    );
    assert.deepEqual(res, { data: cached, pending: true });
    assert.equal(calls, 2);
  }
});
