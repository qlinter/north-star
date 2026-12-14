import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { isIP } from 'node:net';
import { z } from 'zod';
import { metricGuides, guideReviewedAt } from '../config/metric-guide.ts';
import { assetInfo } from '../config/asset-info.ts';
import { assetEvents } from '../config/asset-events.ts';
import { assetEcosystem } from '../config/asset-ecosystem.ts';
import { assetDevelopment } from '../config/asset-development.ts';
import { researchNews } from '../config/research-news.ts';
import { validCalendarDate as validDate } from '../shared/calendar.ts';
import {
  reviewDate,
  validateFollowups,
  type MaintenanceSource,
  type SourceUse,
} from '../shared/source-maintenance.ts';

const entry = z.object({
  url: z.string(),
  checked_at: z.string(),
  method: z.enum(['anonymous-browser-render', 'anonymous-page-content', 'documented-reference']),
  evidence: z.string().trim().min(1),
  reference: z.string().optional(),
  access: z.string().optional(),
  replaces: z.string().optional(),
  change_reason: z.string().optional(),
});
const manifestSchema = z.object({
  reviewed_at: z.string().optional(),
  sources: z.array(z.unknown()),
});

function validateUrl(value: string, allowFragment = false) {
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
  const uses = new Map<string, SourceUse[]>();
  const add = (url: string, use: SourceUse) => uses.set(url, [...(uses.get(url) ?? []), use]);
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

function byReviewDate(a: MaintenanceSource, b: MaintenanceSource) {
  return a.checked_at.localeCompare(b.checked_at) || a.url.localeCompare(b.url);
}

// Both catalogs require a unique, dated review for every URL. Only content
// can refer to a documented identity in place of an anonymous page check.
function reviewedSources(
  input: unknown,
  uses: Map<string, SourceUse[]>,
  today: string,
  contentRoot?: string,
) {
  const manifest = manifestSchema.parse(input);
  const content = contentRoot !== undefined;
  if (!validDate(today)) throw new Error('Invalid review date.');
  if (!content && manifest.reviewed_at !== guideReviewedAt)
    throw new Error('The complete guide review date and source record disagree.');
  const seen = new Set<string>();
  const result = manifest.sources.map((row) => {
    const parsed = entry.safeParse(row);
    if (!parsed.success) throw new Error('Source review is incomplete.');
    const source = parsed.data;
    const { url, checked_at, reference } = source;
    validateUrl(url, content);
    if (seen.has(url)) throw new Error(`Duplicate source: ${url}`);
    seen.add(url);
    const references = uses.get(url);
    if (!references) throw new Error(`Unused source: ${url}`);
    if (!validDate(checked_at) || checked_at > today)
      throw new Error(`Source review is incomplete: ${url}`);
    if (content) {
      if (references.some((use) => use.reviewed_at && use.reviewed_at > checked_at))
        throw new Error(`Content review exceeds its evidence date: ${url}`);
      if (
        source.method === 'documented-reference' &&
        (!reference ||
          !/^docs\/validation\/[a-z0-9-]+\.md$/.test(reference) ||
          !existsSync(path.join(contentRoot, reference)))
      )
        throw new Error(`Documented evidence needs a repository reference: ${url}`);
    } else {
      if (source.access !== 'public' || source.method === 'documented-reference')
        throw new Error(`Source review is incomplete: ${url}`);
      if (Boolean(source.replaces) !== Boolean(source.change_reason))
        throw new Error(`Replacement needs a reason: ${url}`);
    }
    return { ...source, uses: references };
  });
  for (const url of uses.keys()) if (!seen.has(url)) throw new Error(`Link has no review: ${url}`);
  return result;
}

export function contentInventory(
  manifest: unknown,
  uses = contentUses(),
  today = reviewDate(),
  root = process.cwd(),
) {
  return reviewedSources(manifest, uses, today, root);
}

export function inventory(manifest: unknown, guides = metricGuides, today = reviewDate()) {
  const uses = new Map<string, SourceUse[]>();
  for (const [asset, metrics] of Object.entries(guides))
    for (const metric of metrics)
      for (const link of metric.links) {
        const list = uses.get(link.url) ?? [];
        list.push({ asset, metric: metric.key, title: metric.title });
        uses.set(link.url, list);
      }
  return reviewedSources(manifest, uses, today).sort(byReviewDate);
}

type Review = Pick<MaintenanceSource, 'checked_at' | 'method' | 'evidence'>;
export function combinedInventory(
  metricSources: MaintenanceSource[],
  contentSources: MaintenanceSource[],
) {
  const result = new Map<string, MaintenanceSource & { reviews: Review[] }>();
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
  return [...result.values()].sort(byReviewDate);
}

export async function readSourceInventory(root: string, today = reviewDate()) {
  const read = async (name: string) => {
    const file = path.join(root, 'docs', 'validation', name);
    if ((await stat(file)).size > 1024 * 1024) throw new Error('Content records too large');
    return JSON.parse(await readFile(file, 'utf8')) as unknown;
  };
  const [guide, content, pending] = await Promise.all([
    read('public-guide-links.json'),
    read('public-content-links.json'),
    read('source-followups.json'),
  ]);
  const metrics = inventory(guide, undefined, today);
  const sources = combinedInventory(metrics, contentInventory(content, contentUses(), today, root));
  const followups = validateFollowups(pending, sources, today);
  return { sources, followups, metricCount: metrics.length, guideReviewedAt };
}
