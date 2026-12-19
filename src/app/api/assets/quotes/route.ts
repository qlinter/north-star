import { jsonResponse } from '../../../../server/http.ts';
import { rejectNonlocalRead } from '../../../../server/data/request-guard.ts';
import { withReadonlyMarketDatabase } from '../../../../server/db/feed-database.ts';
import { directoryQuotes } from '../../../../server/directory-quotes.ts';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    return jsonResponse(withReadonlyMarketDatabase(directoryQuotes));
  } catch {
    return jsonResponse({ error: '本地行情暂不可读' }, 503);
  }
}
