import { beforeEach, expect, it, vi } from 'vitest';
import { aTeam } from '../../../../../../test/progress';
import { fetchUnitProgress } from '../../../../../_api/progress';
import { findTeams } from '../teams';

vi.mock('../../../../../_api/progress', () => ({ fetchUnitProgress: vi.fn() }));

const find = (q: string) => findTeams(new URLSearchParams({ q }));

beforeEach(() => {
  const items = [aTeam({ name: 'North', path: [{ id: aTeam().id, name: 'Sales' }] })];
  vi.mocked(fetchUnitProgress)
    .mockReset()
    .mockResolvedValue({ ok: true, data: { items, nextCursor: null } });
});

it('finds teams by name, each with the teams it is in and no numbers', async () => {
  expect(await find(' no&rth ')).toEqual({
    kind: 'found',
    next: null,
    teams: [{ id: aTeam().id, name: 'North', path: 'Sales' }],
  });
  expect(fetchUnitProgress).toHaveBeenCalledWith('q=no%26rth');
});

it('lists the top teams when nothing is typed', async () => {
  await find('');
  expect(fetchUnitProgress).toHaveBeenCalledWith('');
});

it('goes on after the page before, and says where the next one starts', async () => {
  const data = { items: [aTeam()], nextCursor: 'third' };
  vi.mocked(fetchUnitProgress).mockResolvedValue({ ok: true, data });
  const found = await findTeams(new URLSearchParams({ q: 'no', after: 'second' }));
  expect(found).toMatchObject({ next: 'third' });
  expect(fetchUnitProgress).toHaveBeenCalledWith('q=no&cursor=second');
});

it('fails for a search the API would refuse, and when the API does not answer', async () => {
  expect(await find('a'.repeat(101))).toEqual({ kind: 'failed' });
  expect(fetchUnitProgress).not.toHaveBeenCalled();
  vi.mocked(fetchUnitProgress).mockResolvedValue({ ok: false, kind: 'forbidden' });
  expect(await find('a')).toEqual({ kind: 'failed' });
});
