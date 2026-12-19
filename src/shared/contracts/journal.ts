import { z } from 'zod';
import { Id, Revision, Timestamp, WriteRequest } from './primitives.ts';
import { NoteRead, NoteWrite } from './research.ts';
import type { Binding } from '../dashboard.ts';

export const SnapshotWrite = WriteRequest.extend({
  chart_dataset_id: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  data_as_of: Timestamp,
  selections: z
    .array(
      z
        .strictObject({
          binding_id: Id,
          observation_id: Id.nullable(),
          revision: Revision.nullable(),
        })
        .refine((value) => (value.observation_id === null) === (value.revision === null)),
    )
    .min(1)
    .max(125),
});
export const JournalWrite = NoteWrite.extend({ note_id: z.uuid(), snapshot_id: z.uuid() });
export const JournalDraft = JournalWrite.omit({ request_id: true }).extend({
  title: z.string().max(200),
  pending_request_id: z.uuid().optional(),
});
export type Draft = Omit<z.infer<typeof JournalDraft>, 'pending_request_id'>;
export const JournalRead = NoteRead.extend({ snapshot_id: z.uuid() });
export type JournalNote = z.infer<typeof JournalRead>;
export type SnapshotEntry = {
  binding: Binding;
  source: { id: string; name: string; url: string };
  observation: null | {
    id: string;
    revision: number;
    value: string;
    observed_at: string;
    source_published_at: string | null;
    period_start: string | null;
    period_end: string | null;
    fetched_at: string;
    available_at: string;
    response_sha256: string;
    adapter_version: string;
  };
  quality: 'missing' | 'stale' | 'available' | 'historical';
};
export type ResearchSnapshot = {
  chart_dataset_id?: string;
  snapshot_id: string;
  schema: 'selected-observations-v1';
  data_as_of: string;
  created_at: string;
  definition_captured_at: string;
  asset_ids: string[];
  entries: SnapshotEntry[];
};
