import { AI_PROVIDERS, type AiProviderId } from '@open-lms/contracts';
import { describe, expect, it, vi } from 'vitest';
import { AiProviderError, callProvider } from '../call.js';
import { TEXT_PROVIDERS } from '../providers.js';

const KEY = 'test-key-0001';
const endpoint = 'https://acme.openai.azure.com';
const input = { model: 'm1', key: KEY, system: 'Be kind', prompt: 'Hello', maxTokens: 50 };

function fakeFetch(status = 200, body: unknown = {}) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}
const call = (provider: AiProviderId, send: typeof fetch, timeoutMs = 1000) =>
  callProvider(provider, { ...input, endpoint }, { timeoutMs, fetch: send });
const failure = async (made: Promise<unknown>): Promise<AiProviderError> => {
  const err = await made.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(err).toBeInstanceOf(AiProviderError);
  return err as AiProviderError;
};

const OPENAI_BODY = {
  model: 'm1',
  instructions: 'Be kind',
  input: 'Hello',
  max_output_tokens: 50,
  store: false,
};
const REQUESTS = {
  openai: {
    url: 'https://api.openai.com/v1/responses',
    headers: { authorization: `Bearer ${KEY}` },
    body: OPENAI_BODY,
  },
  azure_openai: {
    url: `${endpoint}/openai/v1/responses`,
    headers: { 'api-key': KEY },
    body: OPENAI_BODY,
  },
  anthropic: {
    url: 'https://api.anthropic.com/v1/messages',
    headers: { 'x-api-key': KEY, 'anthropic-version': '2026-10-21' },
    body: {
      model: 'm1',
      max_tokens: 50,
      system: 'Be kind',
      messages: [{ role: 'user', content: 'Hello' }],
    },
  },
  google: {
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: { 'x-goog-api-key': KEY },
    body: {
      model: 'm1',
      system_instruction: 'Be kind',
      input: 'Hello',
      generation_config: { max_output_tokens: 50 },
      store: false,
    },
  },
};

describe('a request to a provider', () => {
  it.each(AI_PROVIDERS)('goes to %s as its API wants it, and follows no redirect', async (id) => {
    const send = fakeFetch();
    await call(id, send);
    const [url, init] = send.mock.calls[0];
    const wanted = REQUESTS[id];
    expect(url).toBe(wanted.url);
    expect(init).toMatchObject({ method: 'POST', redirect: 'error', headers: wanted.headers });
    expect(JSON.parse(init?.body as string)).toEqual(wanted.body);
    expect(String(url)).not.toContain(KEY);
  });

  it.each([
    [401, {}, 'key_refused'],
    [400, [{ error: { details: [{ reason: 'API_KEY_INVALID' }] } }], 'key_refused'],
    [403, {}, 'no_model_access'],
    [404, {}, 'no_model_access'],
    [402, {}, 'limit_reached'],
    [429, {}, 'limit_reached'],
    [400, {}, 'not_accepted'],
    [422, {}, 'not_accepted'],
    [500, {}, 'unreachable'],
    [529, {}, 'unreachable'],
  ])('that ends in %i %o is said as %s', async (status, body, reason) => {
    expect(await failure(call('google', fakeFetch(status, body)))).toMatchObject({
      reason,
      status,
    });
  });

  it('keeps the words of the provider and of the network out of the error', async () => {
    const refused = await failure(call('openai', fakeFetch(401, { error: { message: KEY } })));
    const broken = await failure(call('openai', () => Promise.reject(new Error(KEY))));
    expect(broken.reason).toBe('unreachable');
    for (const err of [refused, broken]) {
      expect(err.cause).toBeUndefined();
      expect(`${err.message}${err.stack}${JSON.stringify(err)}`).not.toContain(KEY);
    }
  });

  it('is given up on when no answer comes', async () => {
    const never: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    expect((await failure(call('openai', never, 20))).reason).toBe('unreachable');
  });

  it('is unreachable when the answer is not JSON, as from a proxy', async () => {
    const page = async () => new Response('<html>', { status: 200 });
    expect((await failure(call('openai', page))).reason).toBe('unreachable');
  });
});

const openAiAnswer = (status: string) => ({
  status,
  output: [
    { type: 'reasoning', summary: [] },
    { type: 'message', content: [{ type: 'output_text', text: 'Hi' }] },
  ],
});
const claudeAnswer = (stop_reason: string) => ({
  stop_reason,
  content: [
    { type: 'thinking', thinking: 'x' },
    { type: 'text', text: 'Hi' },
  ],
});
const googleAnswer = (status: string) => ({
  status,
  steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: 'Hi' }] }],
});

describe('the answer of a provider', () => {
  it.each([
    ['openai', openAiAnswer('completed'), openAiAnswer('incomplete')],
    ['azure_openai', openAiAnswer('completed'), openAiAnswer('failed')],
    ['anthropic', claudeAnswer('end_turn'), claudeAnswer('max_tokens')],
    ['anthropic', claudeAnswer('end_turn'), claudeAnswer('refusal')],
    ['google', googleAnswer('completed'), googleAnswer('incomplete')],
  ] as const)('is read for %s only when it is whole', (id, whole, partial) => {
    expect(TEXT_PROVIDERS[id].read(whole)).toBe('Hi');
    expect(TEXT_PROVIDERS[id].read(partial)).toBeUndefined();
    expect(TEXT_PROVIDERS[id].read(null)).toBeUndefined();
  });

  it('is nothing when the model refused in words of its own kind', () => {
    const refusal = [{ type: 'message', content: [{ type: 'refusal', refusal: 'No' }] }];
    const answer = { status: 'completed', output: refusal };
    expect(TEXT_PROVIDERS.openai.read(answer)).toBeUndefined();
  });
});
