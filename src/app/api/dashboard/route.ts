import { csrfToken, guideDashboard, withFeedDatabase } from '../../../server/db/feeds';
import { errorResponse } from '../../../server/http';
export const runtime = 'nodejs';
export function GET() {
  try {
    return withFeedDatabase((db) =>
      Response.json(
        { dashboard: guideDashboard(db), token: csrfToken(db) },
        { headers: { 'Cache-Control': 'no-store' } },
      ),
    );
  } catch {
    return errorResponse(
      'STORAGE_UNAVAILABLE',
      '本地数据暂不可读，请检查数据目录与运行日志。',
      503,
      true,
    );
  }
}
