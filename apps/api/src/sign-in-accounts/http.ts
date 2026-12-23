import { AccountsFault } from './fault.js';

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT';
  url: string;
  headers?: Record<string, string>;
  body?: string;
}

/** `body` is the answer read as JSON, or undefined when it is empty or not JSON. */
export interface HttpAnswer {
  status: number;
  body: unknown;
}

/** The one way a request leaves for the sign-in server. Tests put a fake here. */
export type Http = (request: HttpRequest) => Promise<HttpAnswer>;

export interface FetchHttpOptions {
  fetch?: typeof fetch;
  /** The longest one request may take. */
  timeoutMs?: number;
}

const TIMEOUT_MS = 5000;

function readJson(text: string): unknown {
  try {
    return text === '' ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** `Http` over `fetch`, with a time limit. What the network throws never leaves here as it is. */
export function fetchHttp(options: FetchHttpOptions = {}): Http {
  const { fetch: send = fetch, timeoutMs = TIMEOUT_MS } = options;
  return async ({ url, ...request }) => {
    try {
      // A redirect could carry the token to another host.
      const signal = AbortSignal.timeout(timeoutMs);
      const response = await send(url, { ...request, redirect: 'error', signal });
      return { status: response.status, body: readJson(await response.text()) };
    } catch (err) {
      const late = err instanceof Error && err.name === 'TimeoutError';
      throw new AccountsFault(late ? 'timeout' : 'unreachable');
    }
  };
}
