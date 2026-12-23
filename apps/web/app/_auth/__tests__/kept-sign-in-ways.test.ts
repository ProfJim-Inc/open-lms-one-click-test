import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchSignInWays, type SignInWays } from '../sign-in-ways';

vi.mock('../sign-in-ways', () => ({ fetchSignInWays: vi.fn() }));

const NONE: SignInWays = { kind: 'known', password: true, providers: [] };

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.mocked(fetchSignInWays).mockReset();
});
afterEach(() => vi.useRealTimers());

it.each<SignInWays>([NONE, { kind: 'unknown' }])(
  'asks Keycloak once a minute, however many people open the page: %j',
  async (ways) => {
    vi.mocked(fetchSignInWays).mockResolvedValue(ways);
    const { keptSignInWays } = await import('../kept-sign-in-ways');
    expect(await Promise.all([keptSignInWays(), keptSignInWays()])).toEqual([ways, ways]);
    vi.advanceTimersByTime(59_999);
    await keptSignInWays();
    expect(fetchSignInWays).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await keptSignInWays();
    expect(fetchSignInWays).toHaveBeenCalledTimes(2);
  },
);
