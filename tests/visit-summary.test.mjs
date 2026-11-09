import test from 'node:test';
import assert from 'node:assert/strict';
import { feedBindings } from '../src/config/feeds.ts';
import {
  captureVisit,
  compareVisits,
  exactChange,
  parseVisitSnapshot,
  changeNumber,
} from '../src/shared/visit-summary.ts';
import { createVisitStore, visitStorageKey } from '../src/components/market/visit-store.ts';

const at = '2026-10-28T05:00:00.000Z';
const after = (seconds) => new Date(Date.parse(at) + seconds * 1000);
function frame(value = '100', seconds = 0, source = 'coinmarketcap') {
  const published = after(seconds).toISOString();
  return {
    as_of: published,
    values: feedBindings
      .filter(
        (row) =>
          row.source === source && ['price', 'marketCap', 'circulating'].includes(row.metric),
      )
      .map((row) => ({
        ...row,
        value,
        stale: false,
        source_published_at: published,
        issue: null,
        private_field: 'DO_NOT_SAVE',
      })),
    jobs: [],
    worker_online: true,
  };
}
const first = () => captureVisit(frame(), after(0));
const cell = (before, afterSnapshot) => compareVisits(before, afterSnapshot)[0].cells[0];

test('viewed snapshots contain only fresh displayed fields, preserve zero and use actual source timestamps', () => {
  const input = frame('0');
  const saved = captureVisit(input, after(0));
  assert.equal(saved.observations.length, 18);
  assert.equal(saved.observations[0].value, '0');
  assert.ok(!JSON.stringify(saved).includes('DO_NOT_SAVE'));
  input.values[0].stale = true;
  input.values[1].source_published_at = null;
  input.values[2].source_published_at = after(1).toISOString();
  assert.equal(captureVisit(input, after(0)).observations.length, 15);
  assert.equal(
    captureVisit(frame(), after(901)),
    null,
    'a delayed response cannot save now-expired fields',
  );
  const fallback = frame('12', 0, 'coingecko');
  const mixed = { ...frame(), values: [...input.values, ...fallback.values] };
  assert.equal(captureVisit(mixed, after(0)).observations[0].source, 'coingecko');
});

test('changes retain long decimals without floating point rounding and handle zero denominators', () => {
  assert.deepEqual(exactChange('999999999999999999999.999999999', '1000000000000000000000'), {
    delta: '0.000000001',
    percent: '≈0.00%',
  });
  assert.deepEqual(exactChange('100', '101.235'), { delta: '1.235', percent: '+1.24%' });
  assert.deepEqual(exactChange('100', '98.765'), { delta: '-1.235', percent: '-1.24%' });
  assert.deepEqual(exactChange('0', '3'), { delta: '3', percent: null });
  assert.deepEqual(exactChange('0', '0'), { delta: '0', percent: null });
  assert.equal(changeNumber('-12345.000000001'), '-12,345.000000001');
});

test('comparison excludes missing, switched, redefined, same-time and regressed observations', () => {
  const before = first();
  const current = captureVisit(frame('110', 60), after(60));
  assert.equal(cell(before, current).change.delta, '10');
  assert.equal(cell(null, current).reason, '无上次有效记录');
  assert.equal(cell(before, null).reason, '当前无有效数据');
  assert.equal(
    cell(before, captureVisit(frame('110', 60, 'coingecko'), after(60))).reason,
    '来源已切换',
  );
  const changed = structuredClone(current);
  changed.observations[0].scope += ' revised';
  assert.equal(cell(before, changed).reason, '统计口径已变化');
  changed.observations[0].scope = before.observations[0].scope;
  changed.observations[0].binding += '-v2';
  assert.equal(cell(before, changed).change, null);
  changed.observations[0].binding = before.observations[0].binding;
  changed.observations[0].published_at = at.replace('.000Z', 'Z');
  assert.equal(cell(before, changed).reason, '数据时点未推进');
  changed.observations[0].published_at = after(-1).toISOString();
  assert.equal(cell(before, changed).reason, '数据时点未推进');
  const longGap = captureVisit(frame('110', 30 * 86400), after(30 * 86400));
  assert.equal(cell(before, longGap).change.percent, '+10.00%');
});

test('invalid, future, duplicate and oversized stored records cannot become a comparison baseline', () => {
  const snapshot = first();
  assert.deepEqual(parseVisitSnapshot(JSON.stringify(snapshot), after(0)), snapshot);
  assert.equal(parseVisitSnapshot(null), null);
  for (const invalid of [
    '{',
    JSON.stringify({ ...snapshot, format_version: 2 }),
    JSON.stringify({ ...snapshot, viewed_at: after(120).toISOString() }),
    JSON.stringify({
      ...snapshot,
      observations: [snapshot.observations[0], snapshot.observations[0]],
    }),
    JSON.stringify({ ...snapshot, token: 'private' }),
    ' '.repeat(65537),
  ])
    assert.throws(() => parseVisitSnapshot(invalid, after(0)));
});

test('a visit freezes the previous baseline while saving the latest view for the next visit', () => {
  let raw = null,
    seconds = 0;
  const storage = {
    getItem: () => raw,
    setItem: (key, value) => {
      assert.equal(key, visitStorageKey);
      raw = value;
    },
  };
  const options = { storage: () => storage, clock: () => after(seconds), memory: { latest: null } };
  const visit = createVisitStore(options);
  const end = visit.subscribe(() => {});
  assert.equal(visit.getSnapshot().baseline, null);
  visit.record(frame());
  seconds = 60;
  visit.record(frame('110', 60));
  assert.equal(visit.getSnapshot().baseline, null);
  end();
  visit.subscribe(() => {})();
  assert.equal(visit.getSnapshot().baseline, null, 'strict-mode resubscribe is the same visit');
  const next = createVisitStore(options);
  next.subscribe(() => {});
  assert.equal(next.getSnapshot().baseline.observations[0].value, '110');
  seconds = 120;
  next.record(frame('120', 120));
  assert.equal(next.getSnapshot().baseline.observations[0].value, '110');
  next.record({ ...frame(), values: [] });
  assert.equal(
    JSON.parse(raw).observations[0].value,
    '120',
    'an outage must not erase all valid history',
  );
});

test('quota errors use session memory; a newer stored view is not overwritten; clearing storage resets saved history', () => {
  let raw = null,
    seconds = 0,
    blocked = true;
  const storage = {
    getItem: () => raw,
    setItem: (_, value) => {
      if (blocked) throw new Error('quota');
      raw = value;
    },
  };
  const options = { storage: () => storage, clock: () => after(seconds), memory: { latest: null } };
  const one = createVisitStore(options);
  one.subscribe(() => {});
  one.record(frame());
  assert.equal(one.getSnapshot().saved, false);
  const two = createVisitStore(options);
  two.subscribe(() => {});
  assert.equal(two.getSnapshot().baseline.observations[0].value, '100');
  blocked = false;
  seconds = 60;
  two.record(frame('110', 60));
  raw = JSON.stringify(captureVisit(frame('130', 121), after(121)));
  seconds = 120;
  two.record(frame('120', 90));
  assert.equal(JSON.parse(raw).observations[0].value, '130');
  raw = null;
  const cleared = createVisitStore(options);
  cleared.subscribe(() => {});
  assert.equal(cleared.getSnapshot().baseline, null);
});
