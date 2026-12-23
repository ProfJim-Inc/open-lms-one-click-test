// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { PERSON_ID } from '../../../../../../test/people';
import { fetchPersonUnitRoles } from '../../../../../_api/people';
import { loadTeamRoles } from '../team-roles';

vi.mock('../../../../../_api/people', () => ({ fetchPersonUnitRoles: vi.fn() }));

type Answer = Awaited<ReturnType<typeof fetchPersonUnitRoles>>;
const answer = (result: Answer) => vi.mocked(fetchPersonUnitRoles).mockResolvedValue(result);
const SALES = {
  orgUnitId: 'aaaaaaaa-0000-4000-8000-000000000001',
  unitName: 'Sales',
  role: 'manager',
  sources: ['manual'],
};

beforeEach(() => vi.mocked(fetchPersonUnitRoles).mockReset());

describe('the teams a person holds a role over', () => {
  it('are what the API lists, for a viewer who manages roles', async () => {
    answer({ ok: true, data: { items: [SALES], more: false } });
    expect(await loadTeamRoles(personWith('admin'), PERSON_ID)).toEqual({
      kind: 'held',
      items: [SALES],
      more: false,
    });
  });

  it.each(['manager', 'author'] as const)(
    'are not asked for by a %s, whom the API would refuse',
    async (role) => {
      expect(await loadTeamRoles(personWith(role), PERSON_ID)).toBeNull();
      expect(fetchPersonUnitRoles).not.toHaveBeenCalled();
    },
  );

  it('are not asked for an address that is not a person\u2019s', async () => {
    expect(await loadTeamRoles(personWith('admin'), 'not-an-id')).toBeNull();
    expect(fetchPersonUnitRoles).not.toHaveBeenCalled();
  });

  it.each<Extract<Answer, { ok: false }>>([
    { ok: false, kind: 'forbidden' },
    { ok: false, kind: 'not_found' },
    { ok: false, kind: 'unavailable', reason: 'network' },
    { ok: false, kind: 'error', requestId: null },
  ])(
    'are a problem to say, not a reason to lose the page, when the API answers $kind',
    async (no) => {
      answer(no);
      expect(await loadTeamRoles(personWith('admin'), PERSON_ID)).toEqual({ kind: 'problem' });
    },
  );
});
