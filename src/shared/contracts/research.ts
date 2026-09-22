import { z } from 'zod';
import { EvidenceRef, Id, PageQuery, Revision, Timestamp, WriteRequest } from './primitives.ts';

const noteContent = {
  asset_ids: z.array(Id).min(1).max(20),
  title: z.string().trim().min(1).max(200),
  long_term_facts: z.string().max(20000),
  short_term_facts: z.string().max(20000),
  synthesis: z.string().max(20000),
  counter_evidence: z.string().max(20000),
  evidence_gaps: z.string().max(20000),
  review_questions: z.string().max(20000),
  evidence_refs: z.array(EvidenceRef).max(200),
  next_review_at: Timestamp.nullable(),
};
export const NoteWrite = WriteRequest.extend({
  ...noteContent,
  note_id: Id,
  expected_revision: z.number().int().nonnegative(),
});
export const NoteRead = z.strictObject({
  ...noteContent,
  note_id: Id,
  revision: Revision,
  available_at: Timestamp,
});
export const NoteQuery = PageQuery.extend({ asset_id: Id.optional() });
export const NoteVersionQuery = z.strictObject({ note_id: Id, revision: Revision.optional() });
export const NoteList = z.strictObject({ items: z.array(NoteRead), next_cursor: Id.nullable() });
export const RevisionConflict = z.strictObject({
  expected_revision: z.number().int().nonnegative(),
  current_revision: Revision,
});

const eventContent = {
  subjects: z.array(Id).min(1).max(50),
  category: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  event_time: Timestamp,
  published_at: Timestamp.nullable(),
  status: z.enum(['planned', 'confirmed', 'executed', 'cancelled']),
  evidence_refs: z.array(EvidenceRef).max(200),
};
export const EventWrite = WriteRequest.extend({
  ...eventContent,
  event_id: Id,
  expected_revision: z.number().int().nonnegative(),
});
export const EventRead = z.strictObject({
  ...eventContent,
  event_id: Id,
  revision: Revision,
  available_at: Timestamp,
  supersedes_id: Id.nullable(),
});
export const EventQuery = PageQuery.extend({
  subject_id: Id.optional(),
  status: eventContent.status.optional(),
});
export const EventList = z.strictObject({ items: z.array(EventRead), next_cursor: Id.nullable() });
export const ConfigurationPreview = WriteRequest.extend({
  config_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  expected_version: z.number().int().nonnegative(),
  config: z.record(z.string(), z.unknown()),
});
export const ConfigurationActivate = WriteRequest.extend({
  preview_id: Id,
  config_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  expected_version: z.number().int().nonnegative(),
});
