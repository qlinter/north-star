import { rejectNonlocalRead } from '../../../../../server/data/request-guard.ts';
import { csrfToken, withFeedDatabase } from '../../../../../server/db/feed-database';
import { readWorkspace, saveLayout } from '../../../../../server/db/workspace';
import { journalBody, journalFailure, journalResponse } from '../../../../../server/research/http';
export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    return journalResponse(
      withFeedDatabase((db) => ({ ...readWorkspace(db, id), token: csrfToken(db) })),
    );
  } catch (error) {
    return journalFailure(error, '布局');
  }
}
export async function PUT(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const input = await journalBody(request, '布局', 32768);
    if (input.response) return input.response;
    return journalResponse(withFeedDatabase((db) => saveLayout(db, id, input.body)));
  } catch (error) {
    return journalFailure(error, '布局');
  }
}
