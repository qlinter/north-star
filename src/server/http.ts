import 'server-only';
import { randomUUID } from 'node:crypto';
import { ApiError, type ApiErrorBody } from '../shared/contracts/primitives.ts';

export function errorResponse(
  code: ApiErrorBody['code'],
  message: string,
  status: number,
  retryable = false,
) {
  return Response.json(
    { error: ApiError.parse({ code, message, retryable, trace_id: randomUUID() }) },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}
