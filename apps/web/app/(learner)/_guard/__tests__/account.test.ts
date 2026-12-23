// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../test/me';
import { loadMe } from '../../../_api/me';
import { readMyName } from '../../../_api/my-name';
import { loadAccount } from '../account';

vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/my-name', () => ({ readMyName: vi.fn() }));

const answers = (canChange: boolean) =>
  vi.mocked(readMyName).mockResolvedValue({ ok: true, data: { displayName: 'A', canChange } });

beforeEach(() => {
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs());
  vi.mocked(readMyName).mockReset();
});
afterEach(() => vi.unstubAllEnvs());

it.each([true, false])('says whether the name can be changed: %s', async (canChange) => {
  answers(canChange);
  expect(await loadAccount()).toEqual({ email: 'someone@example.org', canChangeName: canChange });
});

it('offers no change when the API could not say', async () => {
  const failure = { code: 'unreachable', status: 0, requestId: null } as const;
  vi.mocked(readMyName).mockResolvedValue({ ok: false, failure });
  expect(await loadAccount()).toMatchObject({ canChangeName: false });
});

it('knows nothing of someone signed out', async () => {
  vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
  answers(true);
  expect(await loadAccount()).toBeNull();
});

it('asks no API for the invented learner, whose name cannot be changed', async () => {
  vi.stubEnv('LMS_SAMPLE_LEARNER', 'true');
  vi.stubEnv('NODE_ENV', 'development');
  expect(await loadAccount()).toMatchObject({ canChangeName: false });
  expect(readMyName).not.toHaveBeenCalled();
});
