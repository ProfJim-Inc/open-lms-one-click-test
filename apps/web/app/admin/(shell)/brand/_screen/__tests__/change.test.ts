// @vitest-environment node
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { removePicture, saveLook, savePicture } from '../../../../../_api/brand';
import { changeLook, changePicture } from '../change';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/brand', async (load) => ({
  ...(await load<object>()),
  removePicture: vi.fn(),
  saveLook: vi.fn(),
  savePicture: vi.fn(),
}));

const BODY = { contentType: 'image/webp', data: 'UklGRg==' } as const;
const LOOK = {
  mainColor: '#7A1F2B',
  accentColor: '#C2410C',
} as const;
const VERSION = '7d3f8f0e-5a55-4a1e-9f0c-1f1f8a4f0b11';
const NONE = { look: null, logo: null, background: null };

beforeEach(() => vi.resetAllMocks());

describe('changing the brand', () => {
  it.each(['logo', 'background'] as const)(
    'saves the %s, gives its new address and redraws every page',
    async (kind) => {
      const data = { ...NONE, [kind]: { version: VERSION } };
      vi.mocked(savePicture).mockResolvedValue({ ok: true, data });
      const brand = { ...NONE, [kind]: `/learner-api/me/${kind}?v=${VERSION}` };
      expect(await changePicture(kind, BODY)).toEqual({ kind: 'done', brand });
      expect(savePicture).toHaveBeenCalledWith(kind, BODY);
      expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
    },
  );

  it('takes a picture away', async () => {
    vi.mocked(removePicture).mockResolvedValue({ ok: true, data: NONE });
    expect(await changePicture('logo', null)).toEqual({ kind: 'done', brand: NONE });
    expect(removePicture).toHaveBeenCalledWith('logo');
  });

  it('saves the colors', async () => {
    vi.mocked(saveLook).mockResolvedValue({ ok: true, data: { ...NONE, look: LOOK } });
    expect(await changeLook(LOOK)).toEqual({ kind: 'done', brand: { ...NONE, look: LOOK } });
  });

  it('sends nothing that is not a picture or a look', async () => {
    const svg = { ...BODY, contentType: 'image/svg+xml' };
    for (const result of [
      changePicture('logo', svg),
      changePicture('logo', undefined),
      changePicture('favicon', BODY),
      changeLook({ ...LOOK, mainColor: 'red;}' }),
    ]) {
      expect(await result).toEqual({ kind: 'invalid' });
    }
    expect(savePicture).not.toHaveBeenCalled();
    expect(saveLook).not.toHaveBeenCalled();
  });

  it.each([
    [{ ok: false, kind: 'forbidden' }, 'refused'],
    [{ ok: false, kind: 'signed_out' }, 'signed_out'],
    [{ ok: false, kind: 'unavailable', reason: 'auth' }, 'failed'],
    [{ ok: false, kind: 'unavailable', reason: 'network' }, 'unreachable'],
  ] as const)('%o is told as %s, and nothing is redrawn', async (answer, kind) => {
    vi.mocked(saveLook).mockResolvedValue(answer as never);
    expect(await changeLook(LOOK)).toEqual({ kind });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
