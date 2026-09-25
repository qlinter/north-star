import { z } from 'zod';
import { EvidenceRef, Id, Revision, Timestamp, WriteRequest } from './primitives.ts';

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
