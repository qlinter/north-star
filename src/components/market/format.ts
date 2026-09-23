import type { FeedValue } from '../../shared/dashboard';
export function dateLabel(value: string | null) {
  return value
    ? new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(value))
    : '尚未取得';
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
