import { rejectNonlocalRead } from '../../../server/data/request-guard.ts';
import { csrfToken, withMarketDatabase } from '../../../server/db/feed-database';
import { guideDashboard } from '../../../server/db/feeds';
import { errorResponse } from '../../../server/http';
import { startDataWorker } from '../../../server/data/worker-host';
import { reportLocalFailure } from '../../../server/diagnostics';
export const runtime = 'nodejs';
export function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  startDataWorker();
  try {
    return withMarketDatabase((db) =>
      Response.json(
        { dashboard: guideDashboard(db), token: csrfToken(db) },
        { headers: { 'Cache-Control': 'no-store' } },
      ),
    );
  } catch (error) {
    reportLocalFailure('market-api', error);
    return errorResponse(
      'STORAGE_UNAVAILABLE',
      '本地数据暂不可读，请检查数据目录与运行日志。',
      503,
      true,
    );
  }
}
