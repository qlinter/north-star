import { withFeedDatabase } from '../../../../server/db/feed-database';
import { captureHistory } from '../../../../server/db/history';
import { journalBody, journalFailure, journalResponse } from '../../../../server/research/http';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const input = await journalBody(request);
    if (input.response) return input.response;
    return journalResponse(withFeedDatabase((db) => captureHistory(db, input.body)));
  } catch (error) {
    return journalFailure(error);
  }
}
