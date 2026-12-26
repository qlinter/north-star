import { z } from 'zod';
import { assets } from '../config/assets.ts';

const guide = 'northstar.guide-progress.v1.';
const order = 'northstar.asset-order.v1';
const slugs = assets.map((a) => a.slug);
const keys = ['northstar.theme', 'northstar.rail', order, ...slugs.map((slug) => guide + slug)];
const ids = z.array(z.string().max(160)).max(100);
const progress = z.strictObject({
  read: ids,
  followed: ids,
  last: z.string().max(160),
  updatedAt: z.number().nonnegative(),
});
const file = z.strictObject({
  format: z.literal('northstar-preferences-v1'),
  values: z.record(z.string(), z.string().max(16383)),
});

export function preferences(input: unknown) {
  const data = file.parse(input);
  for (const [k, v] of Object.entries(data.values)) {
    if (!keys.includes(k)) throw Error('unknown key');
    if (k === 'northstar.theme') z.enum(['light', 'dark', 'system']).parse(v);
    else if (k === 'northstar.rail') z.enum(['wide', 'small']).parse(v);
    else if (k === order) {
      const list = ids.parse(JSON.parse(v));
      if (list.length !== slugs.length || !slugs.every((s) => list.includes(s)))
        throw Error('invalid order');
    } else progress.parse(JSON.parse(v));
  }
  return data;
}

export function exportPreferences(storage: Pick<Storage, 'getItem'>) {
  const values: Record<string, string> = {};
  for (const key of keys) {
    const value = storage.getItem(key);
    if (value !== null) values[key] = value;
  }
  return preferences({ format: 'northstar-preferences-v1', values });
}

export function importPreferences(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  input: unknown,
  replace: boolean,
) {
  const { values } = preferences(input);
  const previous = new Map<string, string | null>();
  try {
    for (const [key, value] of Object.entries(values)) {
      const old = storage.getItem(key);
      if (old === value || (!replace && old !== null)) continue;
      storage.setItem(key, value);
      previous.set(key, old);
    }
  } catch (error) {
    for (const [key, old] of previous)
      if (old === null) storage.removeItem(key);
      else storage.setItem(key, old);
    throw error;
  }
  return previous.size;
}
