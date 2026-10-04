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
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing body');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        return { response: errorResponse('INVALID_REQUEST', tooLarge, 413) };
      }
      chunks.push(value);
    }
    return { body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown };
  } finally {
    reader.releaseLock();
  }
}
