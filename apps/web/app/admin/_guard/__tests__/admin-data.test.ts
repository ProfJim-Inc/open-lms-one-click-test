// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../test/me';
import { loadMe, type MeResult } from '../../../_api/me';
import { adminData } from '../admin-data';

vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));

const read = vi.fn(async (params: URLSearchParams) => ({ read: params.get('q') }));

const get = (me: MeResult): Promise<Response> => {
  vi.mocked(loadMe).mockResolvedValue(me);
  const GET = adminData<object>('people', read, (refusal) => ({ refused: refusal }));
  return GET(new Request('http://web.test/admin/people/data?q=a'));
};

beforeEach(() => vi.clearAllMocks());

describe('data a page of the admin area reads', () => {
  it('is given to a person who may open the page, and never kept by a cache', async () => {
    const response = await get(signedInAs('admin'));
    expect(await response.json()).toEqual({ read: 'a' });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it.each([
    [{ kind: 'signed_out' }, { kind: 'signed_out', requestId: null }],
    [
      { kind: 'error', requestId: 'req-2' },
      { kind: 'error', requestId: 'req-2' },
    ],
    [signedInAs('author'), { kind: 'page_refused', requestId: null }],
  ] as [MeResult, object][])('is not read otherwise: %j', async (me, refused) => {
    const response = await get(me);
    expect(await response.json()).toEqual({ refused });
    expect(read).not.toHaveBeenCalled();
  });
});
