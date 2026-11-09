import {
  reviewDate,
  reviewIntervalDays,
  inventory,
  contentUses,
  contentInventory,
  combinedInventory,
  dueReviews,
  eventFollowups,
  validateFollowups,
  sourceMaintenanceReport,
} from './lib/source-maintenance.mjs';
export {
  reviewDate,
  reviewIntervalDays,
  inventory,
  contentUses,
  contentInventory,
  combinedInventory,
  dueReviews,
  eventFollowups,
  validateFollowups,
  sourceMaintenanceReport,
} from './lib/source-maintenance.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configureNetworkProxy } from './network-proxy.mjs';
import { writeJsonAtomic } from './lib/json-file.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const manifestPath = path.join(root, 'docs', 'validation', 'public-guide-links.json');
const contentManifestPath = path.join(root, 'docs', 'validation', 'public-content-links.json');
const reportPath = path.join(root, '.local', 'validation', 'guide-source-scan.json');
const followupPath = path.join(root, 'docs', 'validation', 'source-followups.json');
const maintenancePath = path.join(root, '.local', 'validation', 'source-maintenance-report.json');
export function signalKind(hint) {
  if (hint === 'reachable_only') return 'reachable';
  if (hint === 'network_error_hint') return 'network';
  if (hint === 'rate_limited_hint') return 'rate_limit';
  if (hint === 'upstream_error_hint') return 'upstream';
  return 'page_or_access';
}

// A transport recovery still needs a human to verify anonymous data and semantics.
export function compareScans(sources, results, previous = null, today = reviewDate()) {
  if (
    previous &&
    (previous.probe_status === 'network_unavailable' ||
      (previous.sources?.length > 0 &&
        previous.sources.every((source) => source.hint === 'network_error_hint')))
  )
    previous = null;
  const before = new Map((previous?.sources ?? []).map((row) => [row.url, row]));
  const due = dueReviews(sources, today);
  const dueUrls = new Set(due.map((row) => row.url));
  const newAnomalies = [];
  const recovered = [];
  const pendingReview = [];
  sources.forEach((source, index) => {
    const current = results[index];
    const prior = before.get(source.url);
    const kind = signalKind(current.hint);
    const priorKind = prior ? signalKind(prior.hint) : null;
    const change = {
      url: source.url,
      uses: source.uses,
      previous_hint: prior?.hint ?? null,
      current_hint: current.hint,
      kind,
    };
    if (priorKind === 'reachable' && kind !== 'reachable') newAnomalies.push(change);
    if (priorKind && priorKind !== 'reachable' && kind === 'reachable') recovered.push(change);
    const reasons = [
      ...(kind !== 'reachable' ? [kind] : []),
      ...(priorKind && priorKind !== 'reachable' && kind === 'reachable' ? ['recovery'] : []),
      ...(dueUrls.has(source.url) ? ['review_due'] : []),
    ];
    if (reasons.length) pendingReview.push({ ...change, reasons });
  });
  return {
    compared_to: previous?.scanned_at ?? null,
    review_interval_days: reviewIntervalDays,
    new_anomalies: newAnomalies,
    recovered,
    due_reviews: due,
    pending_review: pendingReview,
    event_followups: eventFollowups(sources),
  };
}

function redirectTarget(sourceUrl, location) {
  try {
    const target = new URL(location, sourceUrl);
    return target.protocol === 'https:'
      ? {
          url: `${target.origin}${target.pathname}`,
          login: /\b(log(in|on)|sign[/-]?in|subscribe|pricing|paywall)\b/i.test(
            target.pathname + target.search,
          ),
        }
      : null;
  } catch {
    return null;
  }
}

export async function probeSource(source, transport = fetch) {
  try {
    const response = await transport(source.url, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'omit',
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    const status = response.status;
    const redirect =
      status >= 300 && status < 400
        ? redirectTarget(source.url, response.headers.get('location'))
        : null;
    await response.body?.cancel().catch(() => {});
    const hint =
      status >= 200 && status < 300
        ? 'reachable_only'
        : status >= 300 && status < 400
          ? redirect?.login
            ? 'login_redirect_hint'
            : 'redirect_hint'
          : status === 401 || status === 402
            ? 'auth_or_payment_hint'
            : status === 403
              ? 'access_block_hint'
              : status === 404 || status === 410
                ? 'missing_page_hint'
                : status === 429
                  ? 'rate_limited_hint'
                  : status >= 500
                    ? 'upstream_error_hint'
                    : 'http_status_hint';
    return {
      url: source.url,
      status,
      hint,
      ...(redirect ? { redirect_url: redirect.url } : {}),
    };
  } catch {
    return { url: source.url, status: null, hint: 'network_error_hint' };
  }
}

export async function scanSources(sources, transport = fetch, concurrency = 3) {
  const results = Array(sources.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, sources.length) }, async () => {
      while (next < sources.length) {
        const index = next++;
        results[index] = await probeSource(sources[index], transport);
      }
    }),
  );
  return results;
}

async function main() {
  const mode = process.argv[2] ?? 'check';
  if (!['check', 'due', 'scan', 'report'].includes(mode))
    throw new Error('Usage: guide-source-audit.mjs check|due|scan|report');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const metrics = inventory(manifest);
  const content = contentInventory(
    JSON.parse(await readFile(contentManifestPath, 'utf8')),
    contentUses(),
    reviewDate(),
    root,
  );
  const sources = combinedInventory(metrics, content);
  const followups = validateFollowups(JSON.parse(await readFile(followupPath, 'utf8')), sources);
  console.log(
    `Public sources: ${sources.length} unique URLs, ${sources.reduce((n, row) => n + row.uses.length, 0)} references across metrics/basic/supply/events/ecosystem/development/news; metrics ${metrics.length} URLs, complete guide review ${manifest.reviewed_at}.`,
  );
  if (mode === 'check') return;
  if (mode === 'report') {
    let scan = null;
    try {
      scan = JSON.parse(await readFile(reportPath, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') scan = {};
    }
    const report = sourceMaintenanceReport(sources, scan, followups);
    await writeJsonAtomic(maintenancePath, report);
    console.log(
      `Maintenance tasks: ${report.counts.tasks}; manual follow-ups ${followups.length}; due ${report.counts.due_urls}; pending events ${report.counts.pending_events}; scan ${report.scan.status}. Report: ${maintenancePath}`,
    );
    return;
  }
  if (mode === 'due') {
    const due = dueReviews(sources);
    console.log(`Reviews due after ${reviewIntervalDays} days: ${due.length}.`);
    for (const row of due)
      console.log(
        `${row.due_at} ${row.url} (${row.uses.map((use) => `${use.asset}/${use.category}/${use.metric ?? use.item}`).join(', ')})`,
      );
    const followups = eventFollowups(sources);
    console.log(
      `Pending event follow-ups (independent of the 30-day URL interval): ${followups.length}.`,
    );
    for (const event of followups)
      console.log(
        `${event.asset}/${event.item} ${event.status}, date ${event.date ?? 'unknown'}, reviewed ${event.reviewed_at}: ${event.url}`,
      );
    return;
  }
  await configureNetworkProxy();
  let previous = null;
  try {
    previous = JSON.parse(await readFile(reportPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const results = await scanSources(sources);
  const counts = Object.fromEntries(
    [...new Set(results.map((row) => row.hint))]
      .sort()
      .map((hint) => [hint, results.filter((row) => row.hint === hint).length]),
  );
  const report = {
    format_version: 3,
    scanned_at: new Date().toISOString(),
    probe_status: results.every((result) => result.hint === 'network_error_hint')
      ? 'network_unavailable'
      : 'completed',
    meaning:
      'Transport hints only. HTTP success does not verify anonymous data, metric semantics, or free access. Review changes manually before editing source records.',
    sources: sources.map((source, index) => ({
      ...results[index],
      checked_at: source.checked_at,
      uses: source.uses,
      reviews: source.reviews,
    })),
    counts,
    review: compareScans(sources, results, previous),
  };
  await writeJsonAtomic(reportPath, report);
  console.log(
    `Transport hints: ${JSON.stringify(counts)}. New anomalies: ${report.review.new_anomalies.length}; recovered: ${report.review.recovered.length}; pending manual review: ${report.review.pending_review.length}; due: ${report.review.due_reviews.length}. Report: ${reportPath}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(`[Northstar] Source audit: ${error.message}`);
    process.exitCode = 1;
  });
