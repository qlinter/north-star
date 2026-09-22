import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Decimal,
  Timestamp,
  Period,
  EvidenceRef,
  WriteRequest,
  ApiError,
} from '../src/shared/contracts/primitives.ts';
import {
  dimensionsFor,
  parseObservation,
  Observation,
  AdapterResult,
} from '../src/shared/contracts/data.ts';
import {
  ExternalDataLink,
  PublicPageUrl,
  SourceResolution,
} from '../src/shared/contracts/sources.ts';
import { EventWrite, NoteWrite, ConfigurationActivate } from '../src/shared/contracts/research.ts';

const time = '2026-09-21T00:00:00Z';
const row = {
  observation_id: 'obs:test:1',
  subject_id: 'token:sol',
  metric_id: 'token.supply',
  metric_version: 1,
  dimensions: { kind: 'total' },
  time: { kind: 'snapshot', observed_at: time },
  source_published_at: null,
  fetched_at: time,
  available_at: time,
  value: '634453713.201713411',
  unit: 'SOL',
  source_id: 'rpc:sol',
  source_record_id: 'slot:1',
  source_revision: '1',
  status: 'valid',
  revision: 1,
  supersedes_id: null,
  input_observation_ids: [],
  provenance: { response_sha256: 'a'.repeat(64), adapter_version: 'test-v1' },
};

test('decimal transport preserves large exact values and rejects floats / noncanonical text', () => {
  assert.equal(Decimal.parse('634453713201713411'), '634453713201713411');
  for (const value of ['-1.25', '0', '1.3']) assert.equal(Decimal.parse(value), value);
  for (const value of [1.23, '1e3', 'NaN', '01', '-0', '1.00', '1.'])
    assert.equal(Decimal.safeParse(value).success, false);
});

test('timestamps require UTC and periods are ordered, non-empty', () => {
  assert.equal(Timestamp.safeParse('2026-09-21T08:00:00+08:00').success, false);
  assert.equal(Timestamp.safeParse('2026-09-21').success, false);
  assert.equal(Period.safeParse({ start: time, end: time }).success, false);
  assert.equal(Period.safeParse({ start: '2026-09-22T00:00:00Z', end: time }).success, false);
});

test('registered dimensions reject unknown aliases and unregistered defaults', () => {
  const schema = dimensionsFor({ kind: { allowed: ['total', 'circulating'], default: 'total' } });
  assert.deepEqual(schema.parse({}), { kind: 'total' });
  assert.equal(schema.safeParse({ kind: 'circulating', component: 'total' }).success, false);
  assert.equal(schema.safeParse({ kind: 'max' }).success, false);
  assert.throws(() => dimensionsFor({ kind: { allowed: ['total'], default: 'circulating' } }));
  assert.throws(() =>
    parseObservation({ ...row, dimensions: { kind: 'unknown' } }, { kind: { allowed: ['total'] } }),
  );
});

test('missing never becomes zero and freshness never mutates intrinsic quality', () => {
  assert.equal(Observation.parse(row).value, row.value);
  assert.equal(Observation.safeParse({ ...row, status: 'missing', value: '0' }).success, false);
  assert.equal(Observation.safeParse({ ...row, value: null }).success, false);
  assert.equal(Observation.safeParse({ ...row, status: 'stale' }).success, false);
  assert.equal(
    Observation.safeParse({ ...row, available_at: '2026-09-20T00:00:00Z' }).success,
    false,
  );
});

test('unavailable adapter results cannot smuggle observations or successful coverage', () => {
  const unavailable = {
    kind: 'unavailable',
    requested_period: { start: time, end: '2026-09-22T00:00:00Z' },
    source_time: null,
    coverage: {
      required_samples: 7,
      valid_samples: 0,
      first_valid_at: null,
      unavailable_reason: 'no data',
    },
    reason: 'no data',
    retryable: false,
  };
  assert.equal(AdapterResult.safeParse(unavailable).success, true);
  assert.equal(AdapterResult.safeParse({ ...unavailable, observations: [row] }).success, false);
  assert.equal(
    AdapterResult.safeParse({
      ...unavailable,
      coverage: { ...unavailable.coverage, valid_samples: 8 },
    }).success,
    false,
  );
});

test('public links are separate from facts and reject credential-bearing or executable URLs', () => {
  for (const url of [
    'not a URL',
    'javascript:alert(1)',
    'file:///private',
    'https://user:password@example.com/chart',
    'https://example.com/chart?api_key=secret',
  ])
    assert.equal(PublicPageUrl.safeParse(url).success, false);
  const link = {
    link_id: 'link:test',
    binding_id: 'binding:test',
    source_name: 'Synthetic source',
    page_url: 'https://example.com/chart',
    scope: 'Test metric',
    access_requirement: 'public',
    checked_at: time,
    check_status: 'available',
  };
  assert.equal(ExternalDataLink.safeParse(link).success, true);
  assert.equal(ExternalDataLink.safeParse({ ...link, checked_at: null }).success, false);
  assert.equal(
    EvidenceRef.safeParse({ kind: 'external_link', link_id: link.link_id }).success,
    false,
  );
  assert.equal(
    SourceResolution.safeParse({
      binding_id: 'binding:test',
      alternative_search_status: 'no_qualified_source_in_round',
      unavailable_reason: 'test',
      attempts: [],
      external_links: [link],
    }).success,
    false,
  );
  assert.equal(
    SourceResolution.safeParse({
      binding_id: 'binding:other',
      alternative_search_status: 'pending',
      unavailable_reason: null,
      attempts: [],
      external_links: [link],
    }).success,
    false,
  );
});

test('writes carry idempotency identifiers and expected revisions; future events are allowed', () => {
  assert.equal(WriteRequest.safeParse({}).success, false);
  const note = {
    request_id: '98c51ce3-398c-4e9e-b894-a6fcb151070d',
    note_id: 'note:test',
    expected_revision: 0,
    asset_ids: ['asset:btc'],
    title: 'Question',
    long_term_facts: '',
    short_term_facts: '',
    synthesis: '',
    counter_evidence: '',
    evidence_gaps: '',
    review_questions: '',
    evidence_refs: [],
    next_review_at: null,
  };
  assert.equal(NoteWrite.safeParse(note).success, true);
  assert.equal(NoteWrite.safeParse({ ...note, expected_revision: -1 }).success, false);
  assert.equal(
    NoteWrite.safeParse({
      ...note,
      evidence_refs: [{ kind: 'observation', observation_id: 'obs:1' }],
    }).success,
    false,
  );
  assert.equal(
    EventWrite.safeParse({
      request_id: note.request_id,
      event_id: 'event:test',
      expected_revision: 0,
      subjects: ['token:hype'],
      category: 'unlock',
      title: 'Synthetic future plan',
      event_time: '2027-01-01T00:00:00Z',
      published_at: time,
      status: 'planned',
      evidence_refs: [],
    }).success,
    true,
  );
  assert.equal(
    ConfigurationActivate.safeParse({
      request_id: note.request_id,
      preview_id: 'preview:test',
      expected_version: 0,
    }).success,
    false,
  );
});

test('error envelopes are traceable and strict', () => {
  assert.equal(
    ApiError.safeParse({
      code: 'NOT_FOUND',
      message: 'Not available',
      retryable: false,
      trace_id: '98c51ce3-398c-4e9e-b894-a6fcb151070d',
      api_key: 'synthetic',
    }).success,
    false,
  );
});
