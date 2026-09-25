export function normalizeAssetOrder(value: unknown, defaults: readonly string[]): string[] {
  const saved = Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string' && defaults.includes(id))
    : [];
  return [...new Set([...saved, ...defaults])];
}

export function moveAsset(order: readonly string[], id: string, target: string): string[] {
  const next = [...order];
  const from = next.indexOf(id);
  const to = next.indexOf(target);
  if (from < 0 || to < 0 || from === to) return next;
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
