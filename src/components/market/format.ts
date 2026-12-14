import { sourceById } from '../../config/market-catalog.ts';
import type { FeedValue } from '../../shared/dashboard';
// Preserve the stored decimal text; Number would round long quantities and small changes.
export function exactValue(reading: FeedValue) {
  if (reading.value === null) return null;
  if (reading.unit === 'ratio') {
    const negative = reading.value.startsWith('-');
    const [whole, fraction = ''] = reading.value.replace(/^-/, '').split('.');
    const digits = whole + fraction.padEnd(2, '0');
    const split = whole.length + 2;
    const integer = digits.slice(0, split).replace(/^0+(?=\d)/, '');
    const decimal = digits.slice(split).replace(/0+$/, '');
    const sign = negative
      ? '-'
      : reading.metric.startsWith('change') && reading.value !== '0'
        ? '+'
        : '';
    return `${sign}${integer}${decimal ? `.${decimal}` : ''}%`;
  }
  const unit =
    reading.unit === 'token'
      ? reading.asset.toUpperCase()
      : reading.unit === 'multiple'
        ? '倍'
        : reading.unit;
  return `${reading.value} ${unit}`;
}
const dateFormats = [false, true].map(
  (year) =>
    new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      ...(year ? { year: 'numeric' } : {}),
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
);
export function dateLabel(value: string | null, includeYear = false) {
  return value ? dateFormats[Number(includeYear)].format(new Date(value)) : '尚未取得';
}
export function formatted(reading: Pick<FeedValue, 'metric' | 'asset' | 'unit' | 'value'>) {
  if (reading.value === null) return '—';
  const value = Number(reading.value);
  if (reading.unit === 'multiple')
    return `${value.toLocaleString('zh-CN', { maximumFractionDigits: 4 })} 倍`;
  if (
    reading.unit === 'ratio' &&
    reading.metric.startsWith('change') &&
    value !== 0 &&
    Math.abs(value) < 0.00005
  ) {
    return (
      (value > 0 ? '+' : '') +
      (value * 100).toLocaleString('zh-CN', { maximumSignificantDigits: 1 }) +
      '%'
    );
  }
  if (reading.unit === 'ratio')
    return `${value > 0 && reading.metric.startsWith('change') ? '+' : ''}${(value * 100).toLocaleString('zh-CN', { maximumFractionDigits: reading.metric === 'funding' ? 5 : 2 })}%`;
  return `${reading.unit === 'USD' ? '$' : ''}${value.toLocaleString('zh-CN', { notation: reading.metric === 'price' || reading.unit === 'index' ? 'standard' : 'compact', maximumFractionDigits: reading.metric === 'price' && value < 1 ? 6 : 2 })}`;
}

export function changeClass(value?: string | null) {
  return Number(value) > 0 ? 'value-up' : Number(value) < 0 ? 'value-down' : '';
}

// Group labels only at the precision displayed. Comparison logic keeps the original timestamps.
export function sameDisplayMinute(a: string | null, b: string | null) {
  return !!a && !!b && Math.floor(Date.parse(a) / 60000) === Math.floor(Date.parse(b) / 60000);
}
type PriceStamp = Pick<FeedValue, 'source' | 'source_published_at'>;
export function commonPriceSource(prices: (PriceStamp | undefined)[]) {
  const first = prices[0];
  if (
    !first?.source_published_at ||
    !prices.every(
      (p) =>
        p?.source === first.source &&
        sameDisplayMinute(p.source_published_at, first.source_published_at),
    )
  )
    return null;
  return sourceById.get(first.source)?.name + ' · ' + dateLabel(first.source_published_at);
}
