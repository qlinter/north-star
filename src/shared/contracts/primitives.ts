import { z } from 'zod';

export const Id = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9:._@/-]*$/);
export const Timestamp = z.iso.datetime();
export const Decimal = z
  .string()
  .max(120)
  .regex(/^-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/)
  .refine((value) => value !== '-0', 'Use canonical decimal text');
export const Revision = z.number().int().positive();
export const Period = z
  .strictObject({ start: Timestamp, end: Timestamp })
  .refine(
    (value) => Date.parse(value.start) < Date.parse(value.end),
    'Period must be non-empty and ordered',
  );
export const PageQuery = z.strictObject({
  cursor: Id.optional(),
  limit: z.number().int().min(1).max(100).default(25),
});
export const WriteRequest = z.strictObject({ request_id: z.uuid() });
export const EvidenceRef = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('observation'), observation_id: Id, revision: Revision }),
  z.strictObject({ kind: z.literal('statistic'), result_id: Id, formula_version: Revision }),
  z.strictObject({ kind: z.literal('note'), note_id: Id, revision: Revision }),
  z.strictObject({ kind: z.literal('event'), event_id: Id, revision: Revision }),
]);
export const ApiError = z.strictObject({
  code: z.enum([
    'INVALID_REQUEST',
    'NOT_FOUND',
    'CONFLICT',
    'NOT_IMPLEMENTED',
    'CONFIGURATION_ERROR',
    'STORAGE_UNAVAILABLE',
    'INTERNAL_ERROR',
  ]),
  message: z.string().min(1),
  retryable: z.boolean(),
  trace_id: z.uuid(),
  fields: z.array(z.string()).optional(),
});
export type ApiErrorBody = z.infer<typeof ApiError>;
