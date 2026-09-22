import { z } from 'zod';
import { Decimal, Id, Period, Revision, Timestamp } from './primitives.ts';

export const DimensionRule = z
  .strictObject({
    allowed: z.array(z.string().min(1)).min(1),
    default: z.string().min(1).optional(),
  })
  .refine(
    (rule) => rule.default === undefined || rule.allowed.includes(rule.default),
    'Default must be an allowed value',
  );
export const DimensionDefinition = z.record(z.string().min(1), DimensionRule);

export function dimensionsFor(definition: z.infer<typeof DimensionDefinition>) {
  const checked = DimensionDefinition.parse(definition);
  const fields: Record<string, z.ZodType<string>> = {};
  for (const [key, rule] of Object.entries(checked)) {
    const field = z
      .string()
      .refine((value) => rule.allowed.includes(value), `Unknown dimension value for ${key}`);
    fields[key] = rule.default === undefined ? field : field.default(rule.default);
  }
  return z.strictObject(fields);
}

export const Observation = z
  .strictObject({
    observation_id: Id,
    subject_id: Id,
    metric_id: Id,
    metric_version: Revision,
    dimensions: z.record(z.string(), z.string()),
    time: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('snapshot'), observed_at: Timestamp }),
      z.strictObject({ kind: z.literal('interval'), period: Period }),
    ]),
    source_published_at: Timestamp.nullable(),
    fetched_at: Timestamp,
    available_at: Timestamp,
    value: Decimal.nullable(),
    unit: z.string().min(1),
    source_id: Id,
    source_record_id: Id,
    source_revision: z.string().min(1),
    status: z.enum(['valid', 'partial', 'missing', 'not_applicable', 'disputed']),
    revision: Revision,
    supersedes_id: Id.nullable(),
    input_observation_ids: z.array(Id),
    provenance: z.strictObject({
      response_sha256: z.string().regex(/^[a-f0-9]{64}$/),
      adapter_version: z.string().min(1),
      evidence_url: z.url().optional(),
    }),
  })
  .superRefine((row, ctx) => {
    const absent = row.status === 'missing' || row.status === 'not_applicable';
    if (absent !== (row.value === null))
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Missing/not_applicable has no value; other statuses require a value',
      });
    if (Date.parse(row.available_at) < Date.parse(row.fetched_at))
      ctx.addIssue({
        code: 'custom',
        path: ['available_at'],
        message: 'Cannot be available before ingestion',
      });
  });

// Registration validation is additional to the transport schema: reject unknown dimensions.
export function parseObservation(input: unknown, definition: z.infer<typeof DimensionDefinition>) {
  const row = Observation.parse(input);
  return { ...row, dimensions: dimensionsFor(definition).parse(row.dimensions) };
}

export const Coverage = z
  .strictObject({
    required_samples: z.number().int().nonnegative(),
    valid_samples: z.number().int().nonnegative(),
    first_valid_at: Timestamp.nullable(),
    unavailable_reason: z.string().nullable(),
  })
  .refine(
    (row) => row.valid_samples <= row.required_samples,
    'Valid samples cannot exceed required samples',
  );
const attempt = { requested_period: Period, source_time: Timestamp.nullable(), coverage: Coverage };
export const AdapterResult = z.discriminatedUnion('kind', [
  z.strictObject({
    ...attempt,
    kind: z.literal('upsert_revision'),
    observations: z.array(Observation).min(1),
  }),
  z.strictObject({
    ...attempt,
    kind: z.literal('unchanged'),
    existing_observation_ids: z.array(Id).min(1),
  }),
  z.strictObject({
    ...attempt,
    kind: z.literal('unavailable'),
    reason: z.string().min(1),
    retryable: z.boolean(),
  }),
  z.strictObject({ ...attempt, kind: z.literal('rejected'), reason: z.string().min(1) }),
]);
export const DatasetQuery = z.strictObject({
  binding_ids: z.array(Id).min(1).max(50),
  long_window: Period,
  short_window: Period,
  data_as_of: Timestamp,
  window_end: Timestamp,
  query_mode: z.enum(['current', 'as_known']),
  operations: z.array(z.enum(['series', 'return', 'difference', 'sum'])).max(4),
});
export type ObservationRecord = z.infer<typeof Observation>;
