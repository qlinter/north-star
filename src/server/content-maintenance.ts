import 'server-only';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { ContentMaintenance } from '../shared/content-maintenance';
import {
  inventory,
  contentInventory,
  combinedInventory,
  contentUses,
} from '../../scripts/lib/source-maintenance.mjs';
import {
  validateFollowups,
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
    task.events.some((event) => event.date && event.date < report.review_date)
      ? 0
      : task.reasons.includes('manual_followup')
        ? 1
        : task.reasons.includes('review_due')
          ? 2
          : 3;
  tasks.sort(
    (a, b) =>
      priority(a) - priority(b) ||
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
    const read = async (name: string) => {
      const filename = path.join(root, 'docs', 'validation', name);
      if ((await stat(filename)).size > 1024 * 1024) throw new Error('Content records too large');
      return JSON.parse(await readFile(filename, 'utf8')) as unknown;
    };
    const [metrics, content, pending] = await Promise.all([
      read('public-guide-links.json'),
      read('public-content-links.json'),
      read('source-followups.json'),
    ]);
    const today = reviewDate(now);
    const sources = combinedInventory(
      inventory(metrics, undefined, today),
      contentInventory(content, contentUses(), today, root),
    );
    const followups = validateFollowups(pending, sources, today);
    return { state: 'ready', data: contentMaintenanceList(sources, followups, now) };
  } catch {
    return { state: 'unavailable' };
  }
}
