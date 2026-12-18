import { ApiError, toFailure } from './errors';

export type HttpConfig = {
  /** Origin and prefix of the API, e.g. "https://api.example.com". Empty means same origin. */
  baseUrl: string;
  fetch: typeof fetch;
};

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
};

const isAbort = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'AbortError';

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (text === '') return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * The single place that talks to `fetch`. Resolves with the parsed JSON body
 * and rejects with an ApiError for every failure. A cancelled request rethrows
 * the original AbortError so callers can tell it apart from a real problem.
 */
export async function requestJson(
  config: HttpConfig,
  path: string,
  { method = 'GET', body, signal }: RequestOptions = {},
): Promise<unknown> {
  let response: Response;
  try {
    response = await config.fetch(`${config.baseUrl}${path}`, {
      method,
      signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    if (isAbort(cause)) throw cause;
    throw new ApiError({ kind: 'network' }, { cause });
  }

  const payload = await readBody(response);
  if (!response.ok) throw new ApiError(toFailure(response.status, payload));
  return payload;
}
