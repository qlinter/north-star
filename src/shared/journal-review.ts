export const reviewLabels = {
  all: '全部',
  due: '已到期',
  week: '未来七天',
  unscheduled: '未安排',
} as const;
export type ReviewFilter = keyof typeof reviewLabels;
export function isReviewFilter(input: unknown): input is ReviewFilter {
  return typeof input === 'string' && Object.hasOwn(reviewLabels, input);
}
