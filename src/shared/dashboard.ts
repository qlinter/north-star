import { z } from 'zod';
import { Decimal, Timestamp } from './contracts/primitives.ts';
import type { MetricSourceReviewRecord } from './contracts/sources.ts';

export const Reading = z
  .strictObject({
    binding_id: z.string(),
    value: Decimal,
    observed_at: Timestamp,
    source_published_at: Timestamp.nullable(),
    period_start: Timestamp.nullable(),
    period_end: Timestamp.nullable(),
  })
  .superRefine((reading, ctx) => {
    if (
      (reading.period_start === null) !== (reading.period_end === null) ||
      (reading.period_start &&
        reading.period_end &&
        (reading.period_start >= reading.period_end || reading.observed_at !== reading.period_end))
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'A daily observation requires an ordered interval and its actual end time',
      });
    }
  });
export type ReadingValue = z.infer<typeof Reading>;
export type FeedGroup = 'market' | 'derivatives' | 'chain' | 'background';
export type Binding = {
  id: string;
  asset: string;
  subject: string;
  metric: string;
  label: string;
  unit: 'USD' | 'ratio' | 'index' | 'token' | 'multiple';
  source: string;
  job: string;
  group: FeedGroup;
  scope: string;
  url: string;
  maxAgeSeconds: number;
};
export type FeedValue = Binding & {
  observation_id: string | null;
  value: string | null;
  observed_at: string | null;
  source_published_at: string | null;
  fetched_at: string | null;
  period_start: string | null;
  period_end: string | null;
  revision: number | null;
  stale: boolean;
  issue: string | null;
};
export type FeedJob = {
  id: string;
  source: string;
  state: string;
  last_attempt: string | null;
  last_success: string | null;
  next_run: string;
  error: string | null;
};
export type Dashboard = {
  source_reviews?: MetricSourceReviewRecord[];
  as_of: string;
  values: FeedValue[];
  jobs: FeedJob[];
  observation_count: number;
  worker_online: boolean;
  worker_disabled?: boolean;
  refresh_seconds: number;
};
