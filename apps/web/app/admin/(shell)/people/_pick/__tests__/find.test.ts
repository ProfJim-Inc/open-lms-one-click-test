import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aListedPerson } from '../../../../../../test/people';
import { fetchPeople } from '../../../../../_api/people';
import { findPeople } from '../find';

vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));

beforeEach(() => vi.mocked(fetchPeople).mockReset());

describe('finding a person to pick', () => {
  it('asks for a page of matches, and says where the next one starts', async () => {
    const person = aListedPerson();
    vi.mocked(fetchPeople).mockResolvedValue({
      ok: true,
      data: { items: [person], nextCursor: 'more' },
    });
    expect(await findPeople('far', null)).toEqual({ kind: 'found', items: [person], next: 'more' });
    expect(fetchPeople).toHaveBeenCalledWith('q=far&limit=20');
  });

  it('goes on from where the page before ended', async () => {
    vi.mocked(fetchPeople).mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
    expect(await findPeople('far', 'more')).toEqual({ kind: 'found', items: [], next: null });
    expect(fetchPeople).toHaveBeenCalledWith('q=far&cursor=more&limit=20');
  });

  it.each([7, '', 'x'.repeat(2049)])('fails for a place that is not one: %j', async (after) => {
    expect(await findPeople('far', after)).toEqual({ kind: 'failed' });
    expect(fetchPeople).not.toHaveBeenCalled();
  });

  it.each(['', '   '])('offers the first few people for %j', async (text) => {
    vi.mocked(fetchPeople).mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
    await findPeople(text, null);
    expect(fetchPeople).toHaveBeenCalledWith('limit=20');
  });

  it.each([null, 7, 'x'.repeat(101)])('asks nothing for %j', async (text) => {
    expect(await findPeople(text, null)).toEqual({ kind: 'found', items: [], next: null });
    expect(fetchPeople).not.toHaveBeenCalled();
  });

  it('says so when the search failed', async () => {
    vi.mocked(fetchPeople).mockResolvedValue({ ok: false, kind: 'forbidden' });
    expect(await findPeople('far', null)).toEqual({ kind: 'failed' });
  });
});
