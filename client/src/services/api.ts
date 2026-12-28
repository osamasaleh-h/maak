import { CSRF_HEADER } from '../../../shared/constants.ts';
import type { ApiFailure, ApiSuccess, ErrorCode } from '../../../shared/types.ts';

export class ApiError extends Error {
  constructor(readonly code: ErrorCode | 'NETWORK', message: string) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  let payload: ApiSuccess<T> | ApiFailure;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { [CSRF_HEADER]: '1', ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
    payload = await response.json();
  } catch {
    // Unreachable, timed out, or something other than our server answered.
    throw new ApiError('NETWORK', 'Could not reach the server');
  }
  if (!response.ok || !('data' in payload)) {
    const error = 'error' in payload ? payload.error : undefined;
    throw new ApiError(error?.code ?? 'INTERNAL', error?.message ?? 'Unexpected response');
  }
  return payload.data;
}

export const api = {
  get: <T>(path: string) => call<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => call<T>('POST', path, body),
  patch: <T>(path: string, body: unknown = {}) => call<T>('PATCH', path, body),
};

/** crypto.randomUUID is missing on plain-HTTP network addresses, which is how phones open the demo. */
export function randomUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
