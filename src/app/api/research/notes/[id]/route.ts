import { rejectNonlocalRead } from '../../../../../server/data/request-guard.ts';
import { z } from 'zod';
import { withFeedDatabase } from '../../../../../server/db/feed-database';
import { readNote } from '../../../../../server/research/journal';
import { journalFailure, journalResponse } from '../../../../../server/research/http';
export const runtime = 'nodejs';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const query = new URL(request.url).searchParams.get('revision');
    const revision = query === null ? undefined : z.coerce.number().int().positive().parse(query);
    return journalResponse(withFeedDatabase((db) => readNote(db, id, revision)));
  } catch (error) {
    return journalFailure(error);
  }
}
