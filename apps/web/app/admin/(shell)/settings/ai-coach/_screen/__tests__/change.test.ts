// @vitest-environment node
import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  removeAiCoachPicture,
  saveAiCoach,
  saveAiCoachPicture,
} from '../../../../../../_api/ai-coach';
import { changeCoach, changeCoachPicture } from '../change';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../../_api/ai-coach', async (load) => ({
  ...(await load<object>()),
  removeAiCoachPicture: vi.fn(),
  saveAiCoach: vi.fn(),
  saveAiCoachPicture: vi.fn(),
}));

const COACH = { isOn: true, name: 'Ada', url: 'https://coach.example.org/i/1' };
const PICTURE = { contentType: 'image/webp', data: 'UklGRg==' } as const;
const VERSION = '7d3f8f0e-5a55-4a1e-9f0c-1f1f8a4f0b11';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('LMS_WEB_URL', 'https://learn.example.org');
});
afterEach(() => vi.unstubAllEnvs());

describe('changing the coach', () => {
  it('saves it, and redraws every page', async () => {
    vi.mocked(saveAiCoach).mockResolvedValue({ ok: true, data: { ...COACH, picture: null } });
    expect(await changeCoach(COACH)).toEqual({ kind: 'done', coach: { ...COACH, picture: null } });
    expect(saveAiCoach).toHaveBeenCalledWith(COACH);
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
  });

  it('saves a picture under its new address, and takes it away', async () => {
    const data = { ...COACH, picture: { version: VERSION } };
    vi.mocked(saveAiCoachPicture).mockResolvedValue({ ok: true, data });
    const picture = `/learner-api/me/coach-picture?v=${VERSION}`;
    expect(await changeCoachPicture(PICTURE)).toEqual({
      kind: 'done',
      coach: { ...COACH, picture },
    });
    vi.mocked(removeAiCoachPicture).mockResolvedValue({
      ok: true,
      data: { ...COACH, picture: null },
    });
    expect(await changeCoachPicture(null)).toMatchObject({
      kind: 'done',
      coach: { picture: null },
    });
  });

  it.each([
    'http://coach.example.org',
    'javascript:alert(1)',
    'https://me:secret@coach.example.org',
    'https://learn.example.org/courses',
    'https://learn.example.org:443/',
  ])('sends nothing for the link %s', async (url) => {
    expect(await changeCoach({ ...COACH, url })).toEqual({ kind: 'invalid' });
    expect(saveAiCoach).not.toHaveBeenCalled();
  });

  it('sends nothing that is not a picture', async () => {
    const svg = { ...PICTURE, contentType: 'image/svg+xml' };
    expect(await changeCoachPicture(svg)).toEqual({ kind: 'invalid' });
    expect(saveAiCoachPicture).not.toHaveBeenCalled();
  });

  it('tells a refusal, and redraws nothing', async () => {
    vi.mocked(saveAiCoach).mockResolvedValue({ ok: false, kind: 'forbidden' } as never);
    expect(await changeCoach(COACH)).toEqual({ kind: 'refused' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
