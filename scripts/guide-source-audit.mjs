import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { metricGuides, guideReviewedAt } from '../src/config/metric-guide.ts';
import { assetInfo } from '../src/config/asset-info.ts';
import { assetEvents } from '../src/config/asset-events.ts';
import { assetEcosystem } from '../src/config/asset-ecosystem.ts';
import { assetDevelopment } from '../src/config/asset-development.ts';
import { configureNetworkProxy } from './network-proxy.mjs';
import { writeJsonAtomic } from './lib/json-file.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const manifestPath = path.join(root, 'docs', 'validation', 'public-guide-links.json');
const contentManifestPath = path.join(root, 'docs', 'validation', 'public-content-links.json');
const reportPath = path.join(root, '.local', 'validation', 'guide-source-scan.json');
const followupPath = path.join(root, 'docs', 'validation', 'source-followups.json');
const maintenancePath = path.join(root, '.local', 'validation', 'source-maintenance-report.json');
const allowedMethods = new Set(['anonymous-browser-render', 'anonymous-page-content']);
export const reviewIntervalDays = 30;
// Editorial review dates follow the project's local calendar, not the UTC day.
export const reviewDate = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now);

function validDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

function validateUrl(value, allowFragment = false) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('A source URL is invalid.');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (!allowFragment && url.hash) ||
    isIP(url.hostname.replace(/^\[|\]$/g, '')) ||
    !url.hostname.includes('.') ||
    /\.(local|localhost|internal)$/i.test(url.hostname)
  )
    throw new Error(`Unsafe source URL: ${value}`);
}

export function contentUses(
  catalogs = {
    info: assetInfo,
    events: assetEvents,
    ecosystem: assetEcosystem,
    development: assetDevelopment,
  },
) {
  const uses = new Map();
  const add = (url, use) => uses.set(url, [...(uses.get(url) ?? []), use]);
  for (const [asset, info] of Object.entries(catalogs.info)) {
    for (const link of info.links)
      add(link.url, { asset, category: 'basic', item: link.label, title: link.label });
    for (const link of info.supply.sources)
      add(link.url, { asset, category: 'supply', item: link.label, title: link.label });
  }
  for (const [asset, events] of Object.entries(catalogs.events))
    for (const event of events)
      add(event.source.url, {
        asset,
        category: 'event',
        item: event.id,
        title: event.title,
        reviewed_at: event.reviewedAt,
        status: event.status,
        date: event.date,
      });
  for (const [asset, entries] of Object.entries(catalogs.ecosystem))
    for (const entry of entries)
      add(entry.url, { asset, category: 'ecosystem', item: entry.id, title: entry.name });
  for (const [asset, development] of Object.entries(catalogs.development))
    for (const link of development.links)
      add(link.url, { asset, category: 'development', item: link.label, title: link.label });
  return uses;
}

export function contentInventory(manifest, uses = contentUses(), today = reviewDate()) {
  if (!Array.isArray(manifest.sources) || !validDate(today))
    throw new Error('Content source records are missing or date is invalid.');
  const seen = new Set();
  const result = manifest.sources.map((source) => {
    validateUrl(source.url, true);
    if (seen.has(source.url)) throw new Error(`Duplicate source: ${source.url}`);
    seen.add(source.url);
    if (!uses.has(source.url)) throw new Error(`Unused source: ${source.url}`);
    if (
      !validDate(source.checked_at) ||
      source.checked_at > today ||
      ![...allowedMethods, 'documented-reference'].includes(source.method) ||
      typeof source.evidence !== 'string' ||
      !source.evidence.trim()
    )
      throw new Error(`Content review is incomplete: ${source.url}`);
    if (uses.get(source.url).some((use) => use.reviewed_at && use.reviewed_at > source.checked_at))
      throw new Error(`Event review exceeds its evidence date: ${source.url}`);
    if (
      source.method === 'documented-reference' &&
      (typeof source.reference !== 'string' ||
        !/^docs\/validation\/[^/]+\.md$/.test(source.reference) ||
        !existsSync(path.join(root, source.reference)))
    )
      throw new Error(`Documented evidence needs a repository reference: ${source.url}`);
    return { ...source, uses: uses.get(source.url) };
  });
  for (const url of uses.keys())
    if (!seen.has(url)) throw new Error(`Content link has no review: ${url}`);
  return result;
}

export function combinedInventory(metricSources, contentSources) {
  const result = new Map();
  for (const source of [
    ...metricSources.map((source) => ({
      ...source,
      uses: source.uses.map((use) => ({ ...use, category: 'metric' })),
    })),
    ...contentSources,
  ]) {
    const before = result.get(source.url);
    const review = {
      checked_at: source.checked_at,
      method: source.method,
      evidence: source.evidence,
    };
    result.set(
      source.url,
      before
        ? {
            ...before,
            checked_at: [before.checked_at, source.checked_at].sort()[0],
            uses: [...before.uses, ...source.uses],
            reviews: [...before.reviews, review],
          }
        : { ...source, reviews: [review] },
    );
  }
  return [...result.values()].sort(
    (a, b) => a.checked_at.localeCompare(b.checked_at) || a.url.localeCompare(b.url),
  );
}

export function inventory(manifest, guides = metricGuides, today = reviewDate()) {
  if (!validDate(manifest.reviewed_at) || manifest.reviewed_at !== guideReviewedAt)
    throw new Error('The complete guide review date and source record disagree.');
  if (!Array.isArray(manifest.sources)) throw new Error('Source records are missing.');
  const uses = new Map();
  for (const [asset, metrics] of Object.entries(guides))
    for (const metric of metrics)
      for (const link of metric.links) {
        const list = uses.get(link.url) ?? [];
        list.push({ asset, metric: metric.key, title: metric.title });
        uses.set(link.url, list);
      }
  const seen = new Set();
  const result = manifest.sources.map((source) => {
    validateUrl(source.url);
    if (seen.has(source.url)) throw new Error(`Duplicate source: ${source.url}`);
    seen.add(source.url);
    if (!uses.has(source.url)) throw new Error(`Unused source: ${source.url}`);
    if (
      source.access !== 'public' ||
      !allowedMethods.has(source.method) ||
      typeof source.evidence !== 'string' ||
      !source.evidence.trim() ||
      !validDate(source.checked_at) ||
      source.checked_at > today
    )
      throw new Error(`Source review is incomplete: ${source.url}`);
    if (Boolean(source.replaces) !== Boolean(source.change_reason))
      throw new Error(`Replacement needs a reason: ${source.url}`);
    return {
      url: source.url,
      checked_at: source.checked_at,
      access: source.access,
      method: source.method,
      evidence: source.evidence,
      uses: uses.get(source.url),
      ...(source.replaces
        ? { replaces: source.replaces, change_reason: source.change_reason }
        : {}),
    };
  });
  for (const url of uses.keys())
    if (!seen.has(url)) throw new Error(`Guide link has no review: ${url}`);
  return result.sort(
    (a, b) => a.checked_at.localeCompare(b.checked_at) || a.url.localeCompare(b.url),
  );
}

export function dueReviews(sources, today = reviewDate()) {
  if (!validDate(today)) throw new Error('Invalid review date.');
  const todayTime = Date.parse(`${today}T00:00:00.000Z`);
  return sources.flatMap((source) => {
    const reviewedTime = Date.parse(`${source.checked_at}T00:00:00.000Z`);
    const ageDays = Math.floor((todayTime - reviewedTime) / 86400000);
    if (ageDays < reviewIntervalDays) return [];
    return [
      {
        url: source.url,
        checked_at: source.checked_at,
        due_at: new Date(reviewedTime + reviewIntervalDays * 86400000).toISOString().slice(0, 10),
        age_days: ageDays,
        uses: source.uses,
      },
    ];
  });
}

export function signalKind(hint) {
  if (hint === 'reachable_only') return 'reachable';
  if (hint === 'network_error_hint') return 'network';
  if (hint === 'rate_limited_hint') return 'rate_limit';
  if (hint === 'upstream_error_hint') return 'upstream';
  return 'page_or_access';
}

export function eventFollowups(sources) {
  return sources.flatMap((source) =>
    source.uses
      .filter((use) => use.category === 'event' && ['planned', 'postponed'].includes(use.status))
      .map((use) => ({ url: source.url, ...use })),
  );
}

export function validateFollowups(manifest, sources, today = reviewDate()) {
  if (!Array.isArray(manifest.sources) || !validDate(today))
    throw new Error('Manual follow-ups or review date are invalid.');
  const urls = new Set(sources.map((source) => source.url));
  const seen = new Set();
  for (const entry of manifest.sources) {
    if (!urls.has(entry.url) || seen.has(entry.url))
      throw new Error('Unused or duplicate follow-up URL.');
    seen.add(entry.url);
    if (
      !validDate(entry.attempted_at) ||
      entry.attempted_at > today ||
      ![
        'dynamic_content_unverified',
        'access_restriction',
        'scope_unverified',
        'replacement_required',
      ].includes(entry.reason) ||
      typeof entry.notes !== 'string' ||
      !entry.notes.trim()
    )
      throw new Error('Manual follow-up evidence is incomplete.');
  }
  return manifest.sources;
}

// Rebuild from today's inventory and dates, without treating old scan metadata as current evidence.
export function sourceMaintenanceReport(sources, scan, followups, now = new Date()) {
  const today = reviewDate(now);
  validateFollowups({ sources: followups }, sources, today);
  const hints = new Set([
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
  ]);
  const rows = Array.isArray(scan?.sources) ? scan.sources : [];
  const timestamp = typeof scan?.scanned_at === 'string' ? Date.parse(scan.scanned_at) : NaN;
  const validScan =
    Number.isFinite(timestamp) &&
    timestamp <= now.getTime() &&
    rows.length > 0 &&
    rows.every((row) => row && typeof row.url === 'string' && row.url && hints.has(row.hint)) &&
    new Set(rows.map((row) => row.url)).size === rows.length;
  const scanRows = new Map(validScan ? rows.map((row) => [row.url, row]) : []);
  const ageDays = validScan ? Math.floor((now.getTime() - timestamp) / 86400000) : null;
  const scanStatus = !scan
    ? 'missing'
    : !validScan
      ? 'invalid'
      : rows.every((row) => row.hint === 'network_error_hint')
        ? 'network_unavailable'
        : ageDays >= 7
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
      scanned_at: validScan ? scan.scanned_at : null,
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
  const content = contentInventory(JSON.parse(await readFile(contentManifestPath, 'utf8')));
  const sources = combinedInventory(metrics, content);
  const followups = validateFollowups(JSON.parse(await readFile(followupPath, 'utf8')), sources);
  console.log(
    `Public sources: ${sources.length} unique URLs, ${sources.reduce((n, row) => n + row.uses.length, 0)} references across metrics/basic/supply/events/ecosystem/development; metrics ${metrics.length} URLs, complete guide review ${manifest.reviewed_at}.`,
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
