// Preserve the provider's JSON numeric lexemes, including integers beyond 2^53.
export function parseExactJson(text: string): unknown {
  return JSON.parse(text, ((_key: string, value: unknown, context?: { source?: string }) =>
    typeof value === 'number' ? (context?.source ?? String(value)) : value) as Parameters<
    typeof JSON.parse
  >[1]);
}
export function decimal(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 120) return null;
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(input);
  if (!match) return null;
  const exponent = Number(match[4] ?? 0);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 80) return null;
  const digits = match[2] + (match[3] ?? '');
  const point = match[2].length + exponent;
  const expanded =
    point <= 0
      ? `0.${'0'.repeat(-point)}${digits}`
      : point >= digits.length
        ? digits + '0'.repeat(point - digits.length)
        : `${digits.slice(0, point)}.${digits.slice(point)}`;
  const [integer, fraction = ''] = expanded.split('.');
  const whole = integer.replace(/^0+(?=\d)/, '');
  const tail = fraction.replace(/0+$/, '');
  const value = whole + (tail ? `.${tail}` : '');
  return value === '0' ? value : match[1] + value;
}
export function shift(input: unknown, places: number): string | null {
  const value = decimal(input);
  return value === null ? null : decimal(`${value}e${places}`);
}
export function multiply(a: unknown, b: unknown): string | null {
  const x = decimal(a),
    y = decimal(b);
  if (x === null || y === null) return null;
  const places = (x.split('.')[1]?.length ?? 0) + (y.split('.')[1]?.length ?? 0);
  return decimal(`${BigInt(x.replace('.', '')) * BigInt(y.replace('.', ''))}e-${places}`);
}
