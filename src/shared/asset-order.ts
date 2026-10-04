export function normalizeAssetOrder<T extends string>(value: unknown, defaults: readonly T[]): T[] {
  const allowed = new Set<string>(defaults);
  const saved = Array.isArray(value)
    ? value.filter((id): id is T => typeof id === 'string' && allowed.has(id))
    : [];
  return [...new Set([...saved, ...defaults])];
}

export function moveAsset<T extends string>(order: readonly T[], id: string, target: string): T[] {
  const next = [...order];
  const from = next.findIndex((item) => item === id);
  const to = next.findIndex((item) => item === target);
  if (from < 0 || to < 0 || from === to) return next;
  const [picked] = next.splice(from, 1);
  next.splice(to, 0, picked);
  return next;
}
