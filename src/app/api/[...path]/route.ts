import { errorResponse } from '../../../server/http';

function unavailable() {
  return errorResponse('NOT_FOUND', '该接口尚未开放。', 404);
}
export const GET = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const PATCH = unavailable;
export const DELETE = unavailable;
