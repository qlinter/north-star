import { existsSync } from 'node:fs';
import path from 'node:path';
import { isIP } from 'node:net';
import { metricGuides, guideReviewedAt } from '../../src/config/metric-guide.ts';
import { assetInfo } from '../../src/config/asset-info.ts';
import { assetEvents } from '../../src/config/asset-events.ts';
import { assetEcosystem } from '../../src/config/asset-ecosystem.ts';
import { assetDevelopment } from '../../src/config/asset-development.ts';
import { researchNews } from '../../src/config/research-news.ts';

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

export function validateUrl(value, allowFragment = false) {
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
    news: researchNews,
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
  for (const item of catalogs.news ?? [])
    for (const asset of item.assets)
      add(item.source.url, {
        asset,
        category: 'news',
        item: item.id,
        title: item.title,
        reviewed_at: item.reviewedAt,
      });
  return uses;
}

export function contentInventory(
  manifest,
  uses = contentUses(),
  today = reviewDate(),
  projectRoot = process.cwd(),
) {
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
      throw new Error(`Content review exceeds its evidence date: ${source.url}`);
    if (
      source.method === 'documented-reference' &&
      (typeof source.reference !== 'string' ||
        !/^docs\/validation\/[^/]+\.md$/.test(source.reference) ||
        !existsSync(path.join(projectRoot, 'docs', 'validation', path.basename(source.reference))))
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
