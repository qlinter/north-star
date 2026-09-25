import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Decimal,
  Timestamp,
  EvidenceRef,
  WriteRequest,
  ApiError,
} from '../src/shared/contracts/primitives.ts';
import {
  ExternalDataLink,
  PublicPageUrl,
  SourceResolution,
} from '../src/shared/contracts/sources.ts';
import { NoteWrite } from '../src/shared/contracts/research.ts';

const time = '2026-09-21T00:00:00Z';

test('decimal transport preserves large exact values and rejects floats / noncanonical text', () => {
  assert.equal(Decimal.parse('634453713201713411'), '634453713201713411');
  for (const value of ['-1.25', '0', '1.3']) assert.equal(Decimal.parse(value), value);
  for (const value of [1.23, '1e3', 'NaN', '01', '-0', '1.00', '1.'])
    assert.equal(Decimal.safeParse(value).success, false);
});

test('timestamps require UTC', () => {
  assert.equal(Timestamp.safeParse('2026-09-21T08:00:00+08:00').success, false);
  assert.equal(Timestamp.safeParse('2026-09-21').success, false);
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

test('note writes carry idempotency identifiers and expected revisions', () => {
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
