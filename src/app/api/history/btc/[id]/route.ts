import { withFeedDatabase } from '../../../../../server/db/feed-database.ts';
import { readHistory } from '../../../../../server/db/history.ts';
import { historyCsv } from '../../../../../shared/history.ts';
import { journalRead } from '../../../../../server/research/http.ts';
export const runtime = 'nodejs';
export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return journalRead(request, async () => {
    const { id } = await context.params;
    const dataset = withFeedDatabase((db) => readHistory(db, id));
    if (new URL(request.url).searchParams.get('format') === 'csv')
      return new Response('\uFEFF' + historyCsv(dataset), {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'cache-control': 'no-store',
          'content-disposition': `attachment; filename="btc-${dataset.days}d-${id.slice(0, 12)}.csv"`,
        },
      });
    return dataset;
  });
}
