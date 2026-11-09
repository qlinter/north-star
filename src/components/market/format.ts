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
export function formatted(reading: FeedValue) {
  if (reading.value === null) return '—';
  const value = Number(reading.value);
  if (reading.unit === 'multiple')
    return `${value.toLocaleString('zh-CN', { maximumFractionDigits: 4 })} 倍`;
  if (reading.unit === 'ratio')
    return `${value > 0 && reading.metric.startsWith('change') ? '+' : ''}${(value * 100).toLocaleString('zh-CN', { maximumFractionDigits: reading.metric === 'funding' ? 5 : 2 })}%`;
  return `${reading.unit === 'USD' ? '$' : ''}${value.toLocaleString('zh-CN', { notation: reading.metric === 'price' || reading.unit === 'index' ? 'standard' : 'compact', maximumFractionDigits: reading.metric === 'price' && value < 1 ? 6 : 2 })}`;
}
