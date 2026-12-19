import 'server-only';
import { randomUUID } from 'node:crypto';
import { ApiError, type ApiErrorBody } from '../shared/contracts/primitives.ts';
import { readLimitedBody } from './limited-body.ts';

export function jsonResponse(value: unknown, status = 200, headers?: Record<string, string>) {
  return Response.json(value, {
    status,
    headers: { ...headers, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export function errorResponse(
  code: ApiErrorBody['code'],
  message: string,
  status: number,
  retryable = false,
) {
  return jsonResponse(
    { error: ApiError.parse({ code, message, retryable, trace_id: randomUUID() }) },
    status,
  );
}

// Enforce the byte limit while streaming, including bodies without Content-Length.
export async function readJsonBody(
  request: Request,
  limit: number,
  tooLarge: string,
): Promise<{ body: unknown; response?: never } | { response: Response; body?: never }> {
  if (Number(request.headers.get('content-length') ?? 0) > limit) {
    await request.body?.cancel();
    return { response: errorResponse('INVALID_REQUEST', tooLarge, 413) };
  }
  const bytes = await readLimitedBody(request.body, limit);
  if (bytes === null) return { response: errorResponse('INVALID_REQUEST', tooLarge, 413) };
  return { body: JSON.parse(bytes.toString('utf8')) as unknown };
}
