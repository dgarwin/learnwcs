// The one error format (ApiError in @8bit/shared). Handlers throw HttpError;
// the app's error handler turns it, and anything else, into that shape.
import type { Context } from 'hono'
import type { ApiError, ApiErrorCode } from '@8bit/shared'

export const STATUS: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409 | 429 | 500 | 501> = {
  bad_request: 400, unauthenticated: 401, forbidden: 403, not_found: 404, conflict: 409,
  rate_limited: 429, internal: 500, not_implemented: 501,
}

export class HttpError extends Error {
  readonly code: ApiErrorCode
  readonly details?: unknown
  constructor(code: ApiErrorCode, message: string, details?: unknown) {
    super(message)
    this.name = 'HttpError'
    this.code = code
    this.details = details
  }
}

export function errorBody(code: ApiErrorCode, message: string, details?: unknown): ApiError {
  return { error: { code, message, ...(details === undefined ? {} : { details }) } }
}

export function fail(c: Context, code: ApiErrorCode, message: string, details?: unknown) {
  return c.json(errorBody(code, message, details), STATUS[code])
}
