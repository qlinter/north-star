import { rejectNonlocalRead } from '../../../../server/data/request-guard.ts';
import { withReadonlyMarketDatabase } from '../../../../server/db/feed-database.ts';
import { directoryQuotes } from '../../../../server/directory-quotes.ts';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  try {
    return Response.json(withReadonlyMarketDatabase(directoryQuotes), { headers });
  } catch {
    return Response.json({ error: '本地行情暂不可读' }, { headers, status: 503 });
  }
}
