import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../../../../test/me';
import { aListedPerson } from '../../../../../../../test/people';
import { loadMe } from '../../../../../../_api/me';
import { GET } from '../route';

const fetchPeople = vi.hoisted(() => vi.fn());
vi.mock('../../../../../../_api/people', () => ({ fetchPeople }));
vi.mock('../../../../../../_api/me', () => ({ loadMe: vi.fn() }));

const ask = async (query: string): Promise<unknown> => {
  const answer = await GET(new Request(`http://lms.test/find${query}`));
  expect(answer.headers.get('cache-control')).toBe('no-store');
  return answer.json();
};
const problem = (reason: string) => ({ kind: 'problem', reason });

beforeEach(() => {
  fetchPeople.mockReset();
  vi.mocked(loadMe).mockResolvedValue(signedInAs('it_admin'));
});

describe('finding people to add', () => {
  it('asks for a short page of people and keeps only what the picker shows', async () => {
    fetchPeople.mockResolvedValue({
      ok: true,
      data: { items: [aListedPerson()], nextCursor: 'c2' },
    });
    const { id, displayName, email, status } = aListedPerson();
    expect(await ask('?q=farid&after=c1')).toEqual({
      kind: 'found',
      people: [{ id, name: displayName, email, status }],
      next: 'c2',
    });
    expect(fetchPeople).toHaveBeenCalledWith('q=farid&cursor=c1&limit=10');
  });

  it('lists everyone for an empty search', async () => {
    fetchPeople.mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
    await ask('?q=++');
    expect(fetchPeople).toHaveBeenCalledWith('limit=10');
  });

  it('says a search is too long without asking the API', async () => {
    expect(await ask(`?q=${'x'.repeat(101)}`)).toEqual(problem('too_long'));
    expect(fetchPeople).not.toHaveBeenCalled();
  });

  it.each([
    [{ kind: 'forbidden' }, 'not_allowed'],
    [{ kind: 'signed_out' }, 'signed_out'],
    [{ kind: 'unavailable', reason: 'network' }, 'unreachable'],
    [{ kind: 'error', requestId: 'req-7' }, 'failed'],
  ])('turns %j into a plain reason', async (failure, reason) => {
    fetchPeople.mockResolvedValue({ ok: false, ...failure });
    expect(await ask('?q=a')).toEqual(problem(reason));
  });

  it('asks nothing for someone who may not open the People section', async () => {
    vi.mocked(loadMe).mockResolvedValue(signedInAs('author'));
    expect(await ask('?q=a')).toEqual(problem('not_allowed'));
    vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
    expect(await ask('?q=a')).toEqual(problem('signed_out'));
    expect(fetchPeople).not.toHaveBeenCalled();
  });
});
