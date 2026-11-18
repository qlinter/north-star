import { withFeedDatabase } from '../../../../server/db/feed-database';
import { readSnapshot } from '../../../../server/research/journal';
import { journalFailure, journalResponse } from '../../../../server/research/http';
export const runtime = 'nodejs';
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    return journalResponse(withFeedDatabase((db) => readSnapshot(db, id)));
  } catch (error) {
    return journalFailure(error);
  }
}
