import { rejectNonlocalRead } from '../../../../server/data/request-guard.ts';
import { withFeedDatabase } from '../../../../server/db/feed-database';
import { readSnapshot } from '../../../../server/research/journal';
import { journalFailure, journalResponse } from '../../../../server/research/http';
export const runtime = 'nodejs';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    return journalResponse(withFeedDatabase((db) => readSnapshot(db, id)));
  } catch (error) {
    return journalFailure(error);
  }
}
