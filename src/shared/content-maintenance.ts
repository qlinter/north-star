import type { PendingEvent, SourceUse } from '../../scripts/lib/source-maintenance.mjs';

export type ContentMaintenanceData = {
  as_of: string;
  counts: { total: number; due: number; manual: number; events: number };
  tasks: {
    url: string;
    checked_at: string;
    uses: SourceUse[];
    reasons: string[];
    due_at: string | null;
    manual_reason: string | null;
    events: PendingEvent[];
  }[];
};
export type ContentMaintenance =
  { state: 'ready'; data: ContentMaintenanceData } | { state: 'unavailable' };
