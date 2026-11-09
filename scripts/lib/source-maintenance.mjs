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
import {
  calendarDate as reviewDate,
  validCalendarDate as validDate,
} from '../../src/shared/calendar.ts';
export {
  reviewDate,
  reviewIntervalDays,
  dueReviews,
  eventFollowups,
  validateFollowups,
  sourceMaintenanceReport,
} from '../../src/shared/source-maintenance.ts';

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
