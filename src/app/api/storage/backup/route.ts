import { csrfToken, withReadonlyMarketDatabase } from '../../../../server/db/feed-database.ts';
import { validLocalWrite } from '../../../../server/data/request-guard.ts';
import { backupStorage } from '../../../../server/storage.ts';
import { readLimitedBody } from '../../../../server/limited-body.ts';
import { jsonResponse, errorResponse } from '../../../../server/http.ts';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    if (
      !validLocalWrite(request, () => withReadonlyMarketDatabase(csrfToken)) ||
      (await readLimitedBody(request.body, 0)) === null
    )
      return errorResponse('INVALID_REQUEST', '请从本机设置页创建备份。', 403);
    const overview = await backupStorage();
    if (!overview?.backup?.created) throw Error('Incomplete backup');
    return jsonResponse(overview);
  } catch {
    return errorResponse(
      'STORAGE_UNAVAILABLE',
      '备份未完成，请检查本地目录和可用空间后重试。',
      503,
      true,
    );
  }
}
