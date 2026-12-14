import { z } from 'zod';
import { calendarDate as reviewDate, validCalendarDate, dayMs } from './calendar.ts';
import { isPendingEvent } from './asset-events.ts';

export { reviewDate };
export const reviewIntervalDays = 30;

export function reviewDays(source: MaintenanceSource, today: string) {
  const days = source.uses.map((use) => {
    switch (use.category) {
      case 'event':
        if (!isPendingEvent(use.status)) return 365;
        return use.date && Date.parse(use.date) <= Date.parse(today) + 7 * dayMs ? 1 : 7;
      case 'supply':
        return 60;
      case 'development':
      case 'ecosystem':
        return 90;
      case 'basic':
        return 180;
      case 'metric':
        return /^https:\/\/docs\.|\/docs\//.test(source.url) ? 180 : reviewIntervalDays;
      default:
        return reviewIntervalDays;
    }
  });
  return days.length ? Math.min(...days) : reviewIntervalDays;
}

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

export function dueReviews(sources: MaintenanceSource[], today = reviewDate()) {
  if (!validCalendarDate(today)) throw new Error('Invalid review date.');
  const todayTime = Date.parse(`${today}T00:00:00.000Z`);
  return sources.flatMap((source) => {
    const reviewedTime = Date.parse(`${source.checked_at}T00:00:00.000Z`);
    const ageDays = Math.floor((todayTime - reviewedTime) / dayMs);
    const interval = reviewDays(source, today);
    return ageDays < interval
      ? []
      : [
          {
            url: source.url,
            checked_at: source.checked_at,
            due_at: new Date(reviewedTime + interval * dayMs).toISOString().slice(0, 10),
            age_days: ageDays,
            uses: source.uses,
          },
        ];
  });
}
export function eventFollowups(sources: MaintenanceSource[]): PendingEvent[] {
  return sources.flatMap((source) =>
    source.uses
      .filter((use) => use.category === 'event' && isPendingEvent(use.status))
      .map((use) => ({ url: source.url, ...use })),
  );
}
const followupReasons = new Set([
  'dynamic_content_unverified',
  'access_restriction',
  'scope_unverified',
  'replacement_required',
]);
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export function validateFollowups(
  manifest: unknown,
  sources: MaintenanceSource[],
  today = reviewDate(),
): Followup[] {
  if (!record(manifest) || !Array.isArray(manifest.sources) || !validCalendarDate(today))
    throw new Error('Manual follow-ups or review date are invalid.');
  const urls = new Set(sources.map((source) => source.url));
  const seen = new Set<string>();
  return manifest.sources.map((entry: unknown) => {
    if (
      !record(entry) ||
      typeof entry.url !== 'string' ||
      !urls.has(entry.url) ||
      seen.has(entry.url)
    )
      throw new Error('Unused or duplicate follow-up URL.');
    seen.add(entry.url);
    if (
      !validCalendarDate(entry.attempted_at) ||
      entry.attempted_at > today ||
      typeof entry.reason !== 'string' ||
      !followupReasons.has(entry.reason) ||
      typeof entry.notes !== 'string' ||
      !entry.notes.trim()
    )
      throw new Error('Manual follow-up evidence is incomplete.');
    return {
      ...entry,
      url: entry.url,
      attempted_at: entry.attempted_at,
      reason: entry.reason,
      notes: entry.notes,
    };
  });
}
const Scan = z.object({
  scanned_at: z.string(),
  sources: z
    .array(
      z.object({
        url: z.string().min(1),
        hint: z.enum([
          'reachable_only',
          'network_error_hint',
          'rate_limited_hint',
          'upstream_error_hint',
          'redirect_hint',
          'login_redirect_hint',
          'auth_or_payment_hint',
          'access_block_hint',
          'missing_page_hint',
          'http_status_hint',
        ]),
      }),
    )
    .min(1),
});

// Rebuild from current records; scan hints never certify content or close manual work.
export function sourceMaintenanceReport(
  sources: MaintenanceSource[],
  scan: unknown,
  followups: Followup[],
  now = new Date(),
): MaintenanceReport {
  const today = reviewDate(now);
  validateFollowups({ sources: followups }, sources, today);
  const parsed = Scan.safeParse(scan);
  const rows = parsed.success ? parsed.data.sources : [];
  const timestamp = parsed.success ? Date.parse(parsed.data.scanned_at) : NaN;
  const validScan =
    parsed.success &&
    Number.isFinite(timestamp) &&
    timestamp <= now.getTime() &&
    new Set(rows.map((row) => row.url)).size === rows.length;
  const scanRows = new Map(validScan ? rows.map((row) => [row.url, row]) : []);
  const ageDays = validScan ? Math.floor((now.getTime() - timestamp) / dayMs) : null;
  const scanStatus = !scan
    ? 'missing'
    : !validScan
      ? 'invalid'
      : rows.every((row) => row.hint === 'network_error_hint')
        ? 'network_unavailable'
        : ageDays! >= 7
          ? 'stale'
          : 'available';
  const due = new Set(dueReviews(sources, today).map((row) => row.url));
  const events = eventFollowups(sources);
  const eventUrls = new Set(events.map((event) => event.url));
  const manual = new Map(followups.map((entry) => [entry.url, entry]));
  const tasks = sources.flatMap((source) => {
    const transport = scanRows.get(source.url);
    const reasons = [
      ...(manual.has(source.url) ? ['manual_followup'] : []),
      ...(eventUrls.has(source.url) ? ['event_followup'] : []),
      ...(due.has(source.url) ? ['review_due'] : []),
      ...(!transport
        ? ['not_scanned']
        : transport.hint !== 'reachable_only'
          ? ['transport_hint']
          : []),
    ];
    return reasons.length
      ? [
          {
            url: source.url,
            checked_at: source.checked_at,
            uses: source.uses,
            reasons,
            transport_hint: transport?.hint ?? null,
            ...(manual.has(source.url) ? { manual: manual.get(source.url) } : {}),
          },
        ]
      : [];
  });
  return {
    format_version: 1,
    generated_at: now.toISOString(),
    review_date: today,
    inventory: {
      urls: sources.length,
      references: sources.reduce((count, source) => count + source.uses.length, 0),
    },
    scan: {
      status: scanStatus,
      scanned_at: validScan ? parsed.data.scanned_at : null,
      age_days: ageDays,
      covered_urls: sources.filter((source) => scanRows.has(source.url)).length,
      retired_urls: validScan
        ? rows.filter((row) => !sources.some((source) => source.url === row.url)).length
        : 0,
    },
    counts: {
      tasks: tasks.length,
      manual_followups: followups.length,
      due_urls: due.size,
      pending_events: events.length,
      transport_hints: tasks.filter((task) => task.reasons.includes('transport_hint')).length,
      not_scanned: tasks.filter((task) => task.reasons.includes('not_scanned')).length,
    },
    tasks,
    event_followups: events,
    meaning:
      'Manual maintenance queue only. Transport hints do not certify data or free access; a recent review does not close an explicitly unresolved content follow-up. No dates or configurations were changed.',
  };
}
