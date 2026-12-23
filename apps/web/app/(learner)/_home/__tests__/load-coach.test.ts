// @vitest-environment node
import type { AiCoach } from '@open-lms/contracts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readAiCoach } from '../../../_api/ai-coach';
import { loadCoach } from '../coach';

vi.mock('react', async (load) => ({
  ...(await load<object>()),
  // Once per page in the app; each test is a page of its own.
  cache: (read: unknown) => read,
}));
vi.mock('../../../_api/ai-coach', async (load) => ({
  ...(await load<object>()),
  readAiCoach: vi.fn(),
}));

const INSTALL = {
  name: 'Lee',
  image: 'https://images.example.org/lee.png',
  href: 'https://install.example.org/',
};
const VERSION = '7d3f8f0e-5a55-4a1e-9f0c-1f1f8a4f0b11';
const saved = (coach: Partial<AiCoach>) =>
  vi.mocked(readAiCoach).mockResolvedValue({
    ok: true,
    data: { isOn: true, name: null, url: null, picture: null, ...coach },
  });

beforeEach(() => {
  vi.stubEnv('LMS_COACH_URL', INSTALL.href);
  vi.stubEnv('LMS_COACH_NAME', INSTALL.name);
  vi.stubEnv('LMS_COACH_IMAGE', INSTALL.image);
  vi.stubEnv('LMS_WEB_URL', 'https://learn.example.org');
});
afterEach(() => vi.unstubAllEnvs());

it('is the one of the install until an admin sets something', async () => {
  saved({});
  expect(await loadCoach()).toEqual(INSTALL);
});

it('takes each thing an admin set, and the rest from the install', async () => {
  saved({ name: 'Ada', picture: { version: VERSION } });
  const image = `/learner-api/me/coach-picture?v=${VERSION}`;
  expect(await loadCoach()).toEqual({ ...INSTALL, name: 'Ada', image });
});

it('is gone when it was switched off', async () => {
  saved({ isOn: false, name: 'Ada' });
  expect(await loadCoach()).toBeNull();
});

it('is not replaced by the one of the install when the API cannot say whether it is on', async () => {
  vi.mocked(readAiCoach).mockResolvedValue({ ok: false, failure: {} } as never);
  expect(await loadCoach()).toBeNull();
});

it.each(['https://learn.example.org/courses', 'http://coach.example.org/'])(
  'never opens %s, should it have been saved',
  async (url) => {
    vi.stubEnv('LMS_COACH_URL', '');
    saved({ url });
    expect(await loadCoach()).toMatchObject({ href: null });
  },
);
