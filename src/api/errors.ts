import { isBooking } from '../domain';
import type { Booking } from '../domain';
import type { RemoteIssue } from './contract';

/**
 * Everything that can go wrong with a request, as one closed union.
 * The UI switches on `kind` and never looks at HTTP status codes.
 */
export type ApiFailure =
  /** 409: the slot was taken, possibly by someone else a moment ago. */
  | { kind: 'conflict'; conflictsWith: Booking | null }
  /** 422: the server rejected the data. */
  | { kind: 'validation'; issues: RemoteIssue[] }
  /** 404: the booking no longer exists. */
  | { kind: 'not-found' }
  /** 403: the booking has started and can no longer be changed. */
  | { kind: 'locked' }
  /** The request never got a response. */
  | { kind: 'network' }
  /** Any other status, or a response of an unexpected shape. */
  | { kind: 'unknown'; status: number };

export class ApiError extends Error {
  readonly failure: ApiFailure;

  constructor(failure: ApiFailure, options?: ErrorOptions) {
    super(`API request failed: ${failure.kind}`, options);
    this.name = 'ApiError';
    this.failure = failure;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

function readIssues(body: unknown): RemoteIssue[] {
  const { issues } = asRecord(body);
  if (!Array.isArray(issues)) return [];
  return issues.flatMap((item): RemoteIssue[] => {
    const { code, field } = asRecord(item);
    return typeof code === 'string' && typeof field === 'string' ? [{ code, field }] : [];
  });
}

/**
 * Maps an error response to a failure. Decides by status code first, so a real
 * backend with a different error body still produces the right kind.
 */
export function toFailure(status: number, body: unknown): ApiFailure {
  switch (status) {
    case 409: {
      const { conflictsWith } = asRecord(body);
      return { kind: 'conflict', conflictsWith: isBooking(conflictsWith) ? conflictsWith : null };
    }
    case 422:
      return { kind: 'validation', issues: readIssues(body) };
    case 404:
      return { kind: 'not-found' };
    case 403:
      return { kind: 'locked' };
    default:
      return { kind: 'unknown', status };
  }
}
