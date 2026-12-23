// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { PERSON_ID } from '../../../../../../test/people';
import { fetchGroupsOfPerson } from '../../../../../_api/groups';
import { loadPersonGroups } from '../person-groups';

vi.mock('../../../../../_api/groups', () => ({ fetchGroupsOfPerson: vi.fn() }));

type Answer = Awaited<ReturnType<typeof fetchGroupsOfPerson>>;
const answer = (result: Answer) => vi.mocked(fetchGroupsOfPerson).mockResolvedValue(result);
const BOOKS = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  name: 'Book club',
  sources: ['manual', 'scim'],
  addedAt: '2026-12-01T10:00:00.000Z',
};

beforeEach(() => vi.mocked(fetchGroupsOfPerson).mockReset());

describe('the groups a person is in', () => {
  it('are what the API lists, with how the person is in each', async () => {
    answer({ ok: true, data: { items: [BOOKS], nextCursor: 'c2' } });
    expect(await loadPersonGroups(personWith('manager'), PERSON_ID)).toEqual({
      kind: 'in',
      groups: [{ id: BOOKS.id, name: 'Book club', how: 'Added by hand, From the sync' }],
      more: true,
    });
    expect(fetchGroupsOfPerson).toHaveBeenCalledWith(PERSON_ID, 'limit=100');
  });

  it('are not asked for by a viewer who sees people only over their teams', async () => {
    expect(await loadPersonGroups({ ...personWith(), permissions: [] }, PERSON_ID)).toBeNull();
    expect(fetchGroupsOfPerson).not.toHaveBeenCalled();
  });

  it('are not asked for an address that is not a person\u2019s', async () => {
    expect(await loadPersonGroups(personWith('admin'), 'not-an-id')).toBeNull();
    expect(fetchGroupsOfPerson).not.toHaveBeenCalled();
  });

  it('are a problem to say, not a reason to lose the page, when they cannot be read', async () => {
    answer({ ok: false, kind: 'unavailable', reason: 'network' });
    expect(await loadPersonGroups(personWith('admin'), PERSON_ID)).toEqual({ kind: 'problem' });
  });
});
