import { z } from 'zod';
import { Id, Timestamp } from './primitives.ts';

export const PublicPageUrl = z.url().superRefine((value, ctx) => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return;
  }
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    [...url.searchParams.keys()].some((key) =>
      /(?:key|token|secret|credential|signature|authorization)/i.test(key),
    )
  ) {
    ctx.addIssue({ code: 'custom', message: 'Use a public HTTP(S) page without credentials' });
  }
});
export const SourceAttempt = z.strictObject({
  attempt_id: Id,
  binding_id: Id,
  source_id: Id,
  candidate_url: PublicPageUrl,
  checked_at: Timestamp,
  outcome: z.enum(['usable', 'failed', 'incompatible']),
  reason: z.string().min(1),
  evidence_ref: z.string().min(1),
});
export const ExternalDataLink = z
  .strictObject({
    link_id: Id,
    binding_id: Id,
    source_name: z.string().min(1),
    page_url: PublicPageUrl,
    scope: z.string().min(1),
    access_requirement: z.enum(['public', 'login', 'paid', 'unknown']),
    checked_at: Timestamp.nullable(),
    check_status: z.enum(['pending', 'available', 'unavailable']),
  })
  .refine(
    (link) => link.check_status === 'pending' || link.checked_at !== null,
    'Checked links require a check date',
  );
export const SourceResolution = z
  .strictObject({
    binding_id: Id,
    alternative_search_status: z.enum([
      'pending',
      'investigating',
      'usable',
      'no_qualified_source_in_round',
    ]),
    unavailable_reason: z.string().nullable(),
    attempts: z.array(SourceAttempt),
    external_links: z.array(ExternalDataLink),
  })
  .superRefine((resolution, ctx) => {
    if (
      [...resolution.attempts, ...resolution.external_links].some(
        (item) => item.binding_id !== resolution.binding_id,
      )
    )
      ctx.addIssue({ code: 'custom', message: 'Source records must belong to this binding' });
    if (
      resolution.alternative_search_status === 'no_qualified_source_in_round' &&
      !resolution.attempts.some((item) => item.outcome !== 'usable')
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Record investigation before declaring this round unsuccessful',
      });
  });
export type SourceResolutionRecord = z.infer<typeof SourceResolution>;

// Metric/module targets also exist before a numeric feed binding has been qualified.
export const MetricSourceReview = z.strictObject({
  review_id: Id,
  asset: Id,
  module_id: Id,
  metric_id: Id,
  checked_at: Timestamp,
  status: z.enum(['connected', 'external', 'unverified']),
  conclusion: z.string().min(1),
  attempts: z
    .array(
      SourceAttempt.omit({ binding_id: true }).extend({
        http_status: z.number().int().min(100).max(599).optional(),
        response_sha256: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      }),
    )
    .min(1),
  external_links: z.array(
    z
      .strictObject({
        link_id: Id,
        source_name: z.string().min(1),
        page_url: PublicPageUrl,
        scope: z.string().min(1),
        access_requirement: z.enum(['public', 'login', 'paid', 'unknown']),
        checked_at: Timestamp.nullable(),
        check_status: z.enum(['pending', 'available', 'unavailable']),
      })
      .refine((link) => link.check_status === 'pending' || link.checked_at !== null),
  ),
});
export type MetricSourceReviewRecord = z.infer<typeof MetricSourceReview>;
