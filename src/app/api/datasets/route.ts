import { withFeedDatabase } from '../../../server/db/feed-database';
import { captureSnapshot } from '../../../server/research/journal';
import { journalBody, journalFailure, journalResponse } from '../../../server/research/http';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const input = await journalBody(request);
    if (input.response) return input.response;
    return journalResponse(withFeedDatabase((db) => captureSnapshot(db, input.body)));
  } catch (error) {
    return journalFailure(error);
  }
}
