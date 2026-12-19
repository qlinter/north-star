import { rejectNonlocalRead } from '../../../../../server/data/request-guard.ts';
import { withFeedDatabase } from '../../../../../server/db/feed-database';
import { readHistory } from '../../../../../server/db/history';
import { historyCsv } from '../../../../../shared/history';
import { journalFailure, journalResponse } from '../../../../../server/research/http';
export const runtime = 'nodejs';
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const dataset = withFeedDatabase((db) => readHistory(db, id));
    if (new URL(request.url).searchParams.get('format') === 'csv')
      return new Response('\uFEFF' + historyCsv(dataset), {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'cache-control': 'no-store',
          'content-disposition': `attachment; filename="btc-${dataset.days}d-${id.slice(0, 12)}.csv"`,
        },
      });
    return journalResponse(dataset);
  } catch (error) {
    return journalFailure(error);
  }
}
