import { withFeedDatabase } from '../../../../server/db/feed-database.ts';
import { readSnapshot } from '../../../../server/research/journal.ts';
import { journalRead } from '../../../../server/research/http.ts';
export const runtime = 'nodejs';
export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return journalRead(request, async () => {
    const { id } = await context.params;
    return withFeedDatabase((db) => readSnapshot(db, id));
  });
}
