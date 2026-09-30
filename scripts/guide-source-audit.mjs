import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { metricGuides, guideReviewedAt } from '../src/config/metric-guide.ts';
import { configureNetworkProxy } from './network-proxy.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const manifestPath = path.join(root, 'docs', 'validation', 'public-guide-links.json');
const reportPath = path.join(root, '.local', 'validation', 'guide-source-scan.json');
const allowedMethods = new Set(['anonymous-browser-render', 'anonymous-page-content']);
export const reviewIntervalDays = 30;

function validDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

export function inventory(
  manifest,
  guides = metricGuides,
  today = new Date().toISOString().slice(0, 10),
) {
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
    let url;
    try {
      url = new URL(source.url);
    } catch {
      throw new Error('A source URL is invalid.');
    }
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.hash ||
      isIP(url.hostname.replace(/^\[|\]$/g, '')) ||
      !url.hostname.includes('.') ||
      /\.(local|localhost|internal)$/i.test(url.hostname)
    )
      throw new Error(`Unsafe source URL: ${source.url}`);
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

export function dueReviews(sources, today = new Date().toISOString().slice(0, 10)) {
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

// A transport recovery still needs a human to verify anonymous data and semantics.
export function compareScans(
  sources,
  results,
  previous = null,
  today = new Date().toISOString().slice(0, 10),
) {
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
  if (!['check', 'due', 'scan'].includes(mode))
    throw new Error('Usage: guide-source-audit.mjs check|due|scan');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const sources = inventory(manifest);
  console.log(
    `Guide sources: ${sources.length} unique URLs, ${sources.reduce((n, row) => n + row.uses.length, 0)} metric links; complete review ${manifest.reviewed_at}.`,
  );
  if (mode === 'check') return;
  if (mode === 'due') {
    const due = dueReviews(sources);
    console.log(`Reviews due after ${reviewIntervalDays} days: ${due.length}.`);
    for (const row of due)
      console.log(
        `${row.due_at} ${row.url} (${row.uses.map((use) => `${use.asset}/${use.metric}`).join(', ')})`,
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
    format_version: 2,
    scanned_at: new Date().toISOString(),
    meaning:
      'Transport hints only. HTTP success does not verify anonymous data, metric semantics, or free access. Review changes manually before editing source records.',
    sources: sources.map((source, index) => ({
      ...results[index],
      checked_at: source.checked_at,
      uses: source.uses,
    })),
    counts,
    review: compareScans(sources, results, previous),
  };
  await mkdir(path.dirname(reportPath), { recursive: true });
  const temporary = `${reportPath}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  await rename(temporary, reportPath);
  console.log(
    `Transport hints: ${JSON.stringify(counts)}. New anomalies: ${report.review.new_anomalies.length}; recovered: ${report.review.recovered.length}; pending manual review: ${report.review.pending_review.length}; due: ${report.review.due_reviews.length}. Report: ${reportPath}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(`[Northstar] Source audit: ${error.message}`);
    process.exitCode = 1;
  });
