import { ConnectorError, type ConnectorFailure } from './types.js';

export const REQUEST_MS = 15_000;
const MAX_BYTES = 5_000_000;
const ATTEMPTS = 3;
const MAX_WAIT_MS = 60_000;

export interface ReadOptions {
  key: string;
  signal: AbortSignal;
  /** How often a busy or failing provider is asked before giving up. */
  attempts?: number;
  /** A search too long for an address. It is sent as a body, to a provider's search only. */
  search?: object;
}

type Answer = { json: unknown } | { failure: ConnectorFailure; retryAfterMs?: number };

const FAILURES = new Map<number, ConnectorFailure>([
  [401, 'key_refused'],
  [403, 'missing_access'],
]);

export async function bodyOf(res: Response): Promise<unknown> {
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    bytes += part.value.byteLength;
    if (bytes > MAX_BYTES) {
      await reader.cancel();
      throw new ConnectorError('unavailable');
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

// Some providers answer 403 when too much was asked of them, which passes by itself.
async function failureOf(res: Response): Promise<ConnectorFailure> {
  const failure = FAILURES.get(res.status) ?? 'unavailable';
  if (failure !== 'missing_access') {
    await res.body?.cancel();
    return failure;
  }
  const said = JSON.stringify(await bodyOf(res).catch(() => null));
  return /limit_?exceeded/i.test(said) ? 'unavailable' : failure;
}

function waitOf(res: Response): number | undefined {
  const seconds = Number(res.headers.get('retry-after') ?? Number.NaN);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
}

async function askOnce(url: URL, { key, signal, search }: ReadOptions): Promise<Answer> {
  try {
    const res = await fetch(url, {
      ...(search && { method: 'POST', body: JSON.stringify(search) }),
      headers: {
        authorization: `Bearer ${key}`,
        accept: 'application/json',
        ...(search && { 'content-type': 'application/json' }),
      },
      // The key goes to the provider's own address only, never to one it points at.
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_MS)]),
    });
    if (res.ok) {
      return { json: await bodyOf(res) };
    }
    return { failure: await failureOf(res), retryAfterMs: waitOf(res) };
  } catch {
    return { failure: 'unavailable' };
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One read, asked again when the provider is busy or down. It is a GET, unless it searches. */
export async function readJson(url: URL, options: ReadOptions): Promise<unknown> {
  const attempts = options.attempts ?? ATTEMPTS;
  for (let attempt = 1; ; attempt += 1) {
    const answer = await askOnce(url, options);
    if ('json' in answer) {
      return answer.json;
    }
    const final = answer.failure !== 'unavailable' || attempt >= attempts;
    if (final || options.signal.aborted) {
      throw new ConnectorError(answer.failure);
    }
    await pause(Math.min(answer.retryAfterMs ?? attempt * 1000, MAX_WAIT_MS));
  }
}
