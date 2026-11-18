import test from 'node:test';
import assert from 'node:assert/strict';
import { refreshPending, refreshStatus } from '../src/shared/refresh-status.ts';
import { feedBindings } from '../src/config/feeds.ts';
import { sourceFailureMessage } from '../src/server/data/adapters.ts';

test('refresh distinguishes fresh quotes, cached outage, initial outage and pending work', () => {
  const data = {
    as_of: '2026-09-25T10:00:00.000Z',
    worker_online: true,
    values: feedBindings
      .filter((v) => v.job === 'cmc-quotes')
      .map((v) => ({ ...v, value: '1', stale: false })),
    jobs: [{ state: 'succeeded', next_run: '2026-09-25T10:05:00.000Z', error: null }],
  };
  assert.equal(refreshPending(data), false);
  assert.equal(refreshStatus(data), null);
  data.values = data.values.map((v) => ({ ...v, stale: true }));
  data.jobs[0].error = '行情连接失败';
  assert.match(refreshStatus(data), /已保留上次行情及原始时间/);
  assert.match(refreshStatus(data), /18:05:00/);
  const stopped = refreshStatus({ ...data, worker_online: false });
  assert.match(stopped, /自动更新未运行/);
  assert.doesNotMatch(stopped, /重试|18:05:00/);
  data.values = [];
  assert.match(refreshStatus(data), /暂未取得行情数据/);
  data.jobs[0].state = 'running';
  assert.equal(refreshPending(data), true);
});

test('network diagnostics classify DNS and connection errors without exposing addresses or secrets', () => {
  assert.match(
    sourceFailureMessage(new TypeError('secret', { cause: { code: 'ENOTFOUND' } })),
    /域名解析失败/,
  );
  const message = sourceFailureMessage(
    new TypeError('secret', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT', message: 'secret' } }),
  );
  assert.match(message, /系统代理/);
  assert.doesNotMatch(message, /secret/);
});
