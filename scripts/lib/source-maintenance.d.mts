export type SourceUse = {
  asset: string;
  category?: string;
  metric?: string;
  item?: string;
  title?: string;
  reviewed_at?: string;
  status?: string;
  date?: string | null;
};
export type MaintenanceSource = {
  url: string;
  checked_at: string;
  uses: SourceUse[];
  evidence?: string;
  method?: string;
  access?: string;
};
export type Followup = { url: string; attempted_at: string; reason: string; notes: string };
export type SourceTask = MaintenanceSource & {
  reasons: string[];
  transport_hint: string | null;
  manual?: Followup;
};
export type PendingEvent = SourceUse & { url: string };
export type MaintenanceReport = {
  format_version: number;
  generated_at: string;
  review_date: string;
  inventory: { urls: number; references: number };
  scan: {
    status: string;
    scanned_at: string | null;
    age_days: number | null;
    covered_urls: number;
    retired_urls: number;
  };
  counts: {
    tasks: number;
    manual_followups: number;
    due_urls: number;
    pending_events: number;
    transport_hints: number;
    not_scanned: number;
  };
  tasks: SourceTask[];
  event_followups: PendingEvent[];
  meaning: string;
};
export const reviewIntervalDays: number;
export function reviewDate(now?: Date): string;
export function validateUrl(value: string, allowFragment?: boolean): void;
export function contentUses(catalogs?: unknown): Map<string, SourceUse[]>;
export function contentInventory(
  manifest: unknown,
  uses?: Map<string, SourceUse[]>,
  today?: string,
  projectRoot?: string,
): MaintenanceSource[];
export function inventory(manifest: unknown, guides?: unknown, today?: string): MaintenanceSource[];
export function combinedInventory(
  metrics: MaintenanceSource[],
  content: MaintenanceSource[],
): MaintenanceSource[];
export function dueReviews(
  sources: MaintenanceSource[],
  today?: string,
): (MaintenanceSource & { due_at: string; age_days: number })[];
export function eventFollowups(sources: MaintenanceSource[]): PendingEvent[];
export function validateFollowups(
  manifest: unknown,
  sources: MaintenanceSource[],
  today?: string,
): Followup[];
export function sourceMaintenanceReport(
  sources: MaintenanceSource[],
  scan: unknown,
  followups: Followup[],
  now?: Date,
): MaintenanceReport;
