import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { startDataWorker } from '../src/server/data/worker-host.ts';

test('page requests cannot bypass worker restart delay or spawn duplicate workers', (t) => {
  const previous = process.env.NORTHSTAR_DISABLE_WORKER;
  process.env.NORTHSTAR_DISABLE_WORKER = '0';
  const children = [];
  const retries = [];
  t.mock.method(childProcess, 'spawn', () => {
    const child = new EventEmitter();
    child.unref = () => {};
    child.channel = { unref() {} };
    children.push(child);
    return child;
  });
  syncBuiltinESMExports();
  t.mock.method(globalThis, 'setTimeout', (run, milliseconds) => {
    retries.push({ run, milliseconds });
    return { unref() {} };
  });
  t.mock.method(console, 'error', () => {});
  t.after(() => {
    delete globalThis.northstarWorker;
    delete globalThis.northstarWorkerRestart;
    if (previous === undefined) delete process.env.NORTHSTAR_DISABLE_WORKER;
    else process.env.NORTHSTAR_DISABLE_WORKER = previous;
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });

  startDataWorker();
  startDataWorker();
  assert.equal(children.length, 1);
  children[0].emit('error', new Error('synthetic spawn failure'));
  children[0].emit('exit', 1);
  for (let i = 0; i < 10; i++) startDataWorker();
  assert.equal(children.length, 1, 'requests during backoff must not spawn');
  assert.equal(retries.length, 1, 'error and exit share one restart');
  assert.equal(retries[0].milliseconds, 30000);

  retries[0].run();
  startDataWorker();
  assert.equal(children.length, 2);
  children[0].emit('exit', 1);
  assert.equal(retries.length, 1, 'late events from an old worker cannot restart the new one');
  children[1].emit('exit', 1);
  assert.equal(retries.length, 2);
  process.env.NORTHSTAR_DISABLE_WORKER = '1';
  retries[1].run();
  assert.equal(children.length, 2, 'disabled worker stays stopped after a queued retry');
});
