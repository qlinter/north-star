import { rejectNonlocalRead } from '../../../../server/data/request-guard.ts';
import { withFeedDatabase } from '../../../../server/db/feed-database';
import { listNotes, writeNote } from '../../../../server/research/journal';
import { journalBody, journalFailure, journalResponse } from '../../../../server/research/http';
import { Id } from '../../../../shared/contracts/primitives';
export const runtime = 'nodejs';
export function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    const cursor = new URL(request.url).searchParams.get('cursor');
    if (cursor !== null) Id.parse(cursor);
    return journalResponse(withFeedDatabase((db) => listNotes(db, cursor ?? '')));
  } catch (error) {
    return journalFailure(error);
  }
}
export async function POST(request: Request) {
  try {
    const input = await journalBody(request);
    if (input.response) return input.response;
    return journalResponse(withFeedDatabase((db) => writeNote(db, input.body)));
  } catch (error) {
    return journalFailure(error);
  }
}
