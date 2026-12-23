import { afterEach, describe, expect, it, vi } from 'vitest';
import { readJson } from '../read-json.js';

const read = () =>
  readJson(new URL('https://provider.example.test/files'), {
    key: 'key',
    signal: new AbortController().signal,
    attempts: 1,
  });
const answer = (body: BodyInit) =>
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(body, { status: 403 })));
const googleSays = (reason: string) =>
  answer(JSON.stringify({ error: { code: 403, errors: [{ domain: 'usageLimits', reason }] } }));

afterEach(() => vi.unstubAllGlobals());

describe('a provider that answers 403', () => {
  it.each(['userRateLimitExceeded', 'rateLimitExceeded', 'dailyLimitExceeded'])(
    'is only busy when it says %s',
    async (reason) => {
      googleSays(reason);
      await expect(read()).rejects.toMatchObject({ reason: 'unavailable' });
    },
  );

  it('took the access away when it says anything else', async () => {
    googleSays('insufficientFilePermissions');
    await expect(read()).rejects.toMatchObject({ reason: 'missing_access' });
    answer('not json');
    await expect(read()).rejects.toMatchObject({ reason: 'missing_access' });
  });
});
