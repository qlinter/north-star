import type { AssetEvent } from '../config/asset-events.ts';

export const isPendingEvent = (status: unknown) => status === 'planned' || status === 'postponed';
export const eventStatusLabels: Record<AssetEvent['status'], string> = {
  confirmed: '已确认',
  announced: '已公告',
  planned: '计划中',
  postponed: '已延期',
  cancelled: '已取消',
};
export const eventDateLabels: Record<AssetEvent['dateKind'], string> = {
  occurred: '发生日期',
  announcement: '公告日期',
  expected: '计划日期',
};
