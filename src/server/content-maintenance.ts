import 'server-only';
import type { ContentMaintenance } from '../shared/content-maintenance';
import { readSourceInventory } from './source-inventory.ts';
import {
  sourceMaintenanceReport,
  reviewDate,
  dueReviews,
  type MaintenanceSource,
  type Followup,
} from '../shared/source-maintenance.ts';

// Same rule engine as sources:report, without transport hints or external requests.
export function contentMaintenanceList(
  sources: MaintenanceSource[],
  followups: Followup[],
  now = new Date(),
) {
  const report = sourceMaintenanceReport(sources, null, followups, now);
  const due = new Map(dueReviews(sources, report.review_date).map((row) => [row.url, row.due_at]));
  const tasks = report.tasks
    .map((task) => ({
      url: task.url,
      checked_at: task.checked_at,
      uses: task.uses,
      reasons: task.reasons.filter((reason) => reason !== 'not_scanned'),
      due_at: due.get(task.url) ?? null,
      manual_reason: task.manual?.reason ?? null,
      events: report.event_followups.filter((event) => event.url === task.url),
    }))
    .filter((task) => task.reasons.length > 0);
  const priority = (task: (typeof tasks)[number]) =>
    task.events.length ? 0 : task.manual_reason ? 1 : 2;
  const nextEvent = (task: (typeof tasks)[number]) =>
    task.events.map((event) => event.date ?? '9999-12-31').sort()[0] ?? '';
  tasks.sort(
    (a, b) =>
      priority(a) - priority(b) ||
      nextEvent(a).localeCompare(nextEvent(b)) ||
      (a.due_at ?? '').localeCompare(b.due_at ?? '') ||
      a.checked_at.localeCompare(b.checked_at) ||
      a.url.localeCompare(b.url),
  );
  return {
    as_of: report.review_date,
    tasks,
    counts: {
      total: tasks.length,
      due: report.counts.due_urls,
      manual: report.counts.manual_followups,
      events: report.counts.pending_events,
    },
  };
}
export async function readContentMaintenance(
  now = new Date(),
  root = process.cwd(),
): Promise<ContentMaintenance> {
  try {
    const { sources, followups } = await readSourceInventory(root, reviewDate(now));
    return { state: 'ready', data: contentMaintenanceList(sources, followups, now) };
  } catch {
    return { state: 'unavailable' };
  }
}
