import { beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith, signedInAs } from '../../../../../../test/me';
import { loadMe, type MeResult } from '../../../../../_api/me';
import * as group from '../[id]/page';
import * as groups from '../page';

vi.mock('next/navigation', () => ({ useRouter: vi.fn(), usePathname: vi.fn(), redirect: vi.fn() }));
vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));

const UNIT = '33333333-3333-4333-8333-000000000001';
/** Sees the people of one team only, so the API keeps groups closed to them. */
const TEAM_MANAGER: MeResult = {
  kind: 'ok',
  me: {
    ...personWith(),
    unitRoles: [{ orgUnitId: UNIT, role: 'manager', permissions: ['people.read'] }],
  },
};
const answer = (result: MeResult) => vi.mocked(loadMe).mockResolvedValue(result);

beforeEach(() => {
  vi.mocked(loadMe).mockReset();
});

describe.each([
  ['the list of groups', groups, 'Groups'],
  ["one group's page", group, 'Group'],
])('the browser-tab title of %s', (_page, { generateMetadata }, name) => {
  it('names the page, not the People page above it', async () => {
    answer(signedInAs('admin'));
    expect((await generateMetadata()).title).toBe(`${name} · Open LMS admin`);
  });

  it.each<[string, MeResult, string]>([
    ['who sees only their teams', TEAM_MANAGER, 'No access'],
    ['who may not see people', signedInAs('author'), 'No access'],
    ['who is signed out', { kind: 'signed_out' }, 'You are signed out'],
  ])('does not name it to a person %s', async (_who, result, title) => {
    answer(result);
    expect((await generateMetadata()).title).toBe(`${title} · Open LMS admin`);
  });
});
