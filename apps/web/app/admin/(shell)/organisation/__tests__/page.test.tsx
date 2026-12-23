import { act, cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../test/me';
import { resetRequest } from '../../../../../test/next-headers';
import { navigation, resetNavigation } from '../../../../../test/next-navigation';
import { aChild, aMember, aUnit } from '../../../../../test/org-units';
import { renderInTheme } from '../../../../../test/render';
import { loadMe, type Me } from '../../../../_api/me';
import { fetchManagers, fetchMembers, fetchUnit, fetchUnits } from '../../../../_api/org-units';
import OrganisationLayout from '../layout';
import Page from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../../test/next-headers')).headersMock);
vi.mock('../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../_api/org-units', () => ({
  fetchManagers: vi.fn(),
  fetchMembers: vi.fn(),
  fetchUnit: vi.fn(),
  fetchUnits: vi.fn(),
}));
vi.mock('../_actions/actions', () => ({ changeUnitAction: vi.fn(), changeMemberAction: vi.fn() }));
vi.mock('../../people/_pick/actions', () => ({ findPeopleAction: vi.fn() }));

const DIVISION = aUnit({ name: 'Northwind operations', childCount: 1 });
const TEAM = aChild(DIVISION, { name: 'Harbour team', memberCount: 1 });
const OTHER = aUnit({ name: 'Mill team', kind: 'team' });
const MEMBER = aMember({ memberships: [{ orgUnitId: TEAM.id, source: 'manual', addedAt: '' }] });
const page = <T,>(items: T[]) => ({ ok: true as const, data: { items, nextCursor: null } });

const managerOver = (orgUnitId: string): Me => ({
  ...personWith(),
  unitRoles: [{ orgUnitId, role: 'manager', permissions: ['people.read', 'progress.read'] }],
});
const VIEWERS = {
  'an IT admin': personWith('it_admin'),
  'an admin': personWith('admin'),
  'a manager of everyone': personWith('manager'),
  'a manager over this unit': managerOver(TEAM.id),
  'a manager over the unit above': managerOver(DIVISION.id),
  'a manager over another unit': managerOver(OTHER.id),
  'a creator': personWith('author'),
  'a learner': personWith(),
} satisfies Record<string, Me>;
type Viewer = keyof typeof VIEWERS;

/** The team's card as this person gets it, when the API lets them read the team. */
async function open(viewer: Viewer): Promise<void> {
  vi.mocked(loadMe).mockResolvedValue({ kind: 'ok', me: VIEWERS[viewer] });
  navigation.search = `unit=${TEAM.id}`;
  const card = await Page({ searchParams: Promise.resolve({ unit: TEAM.id }) });
  await act(async () => renderInTheme(await OrganisationLayout({ children: card })));
}

const people = () => within(screen.getByRole('list', { name: 'People in this unit' }));

beforeEach(() => {
  resetNavigation('/admin/organisation');
  resetRequest();
  vi.resetAllMocks();
  vi.mocked(fetchUnits).mockResolvedValue(page([DIVISION]));
  vi.mocked(fetchUnit).mockResolvedValue({ ok: true, data: TEAM });
  vi.mocked(fetchMembers).mockResolvedValue(page([MEMBER]));
  vi.mocked(fetchManagers).mockResolvedValue(page([]));
});
afterEach(cleanup);

describe('opening a person from the card of a unit', () => {
  it.each<Viewer>([
    'an IT admin',
    'an admin',
    'a manager of everyone',
    'a manager over this unit',
    'a manager over the unit above',
  ])('%s gets each name as a link to the person', async (viewer) => {
    await open(viewer);
    const link = people().getByRole('link', { name: 'Tomas Lindqvist' });
    expect(link.getAttribute('href')).toBe(`/admin/people/${MEMBER.id}`);
  });

  it('a manager over another unit gets names that are not links', async () => {
    await open('a manager over another unit');
    expect(people().getByText('Tomas Lindqvist')).toBeTruthy();
    expect(people().queryByRole('link')).toBeNull();
  });

  it.each<Viewer>(['a creator', 'a learner'])('%s is not shown the card at all', async (viewer) => {
    await open(viewer);
    expect(screen.queryByRole('list', { name: 'People in this unit' })).toBeNull();
    expect(fetchMembers).not.toHaveBeenCalled();
  });
});

describe('changing who is in a unit from its card', () => {
  const addPeople = () => screen.queryByRole('button', { name: /^Add people/ });
  const remove = () => screen.queryByRole('button', { name: /^Remove from unit/ });

  it.each<Viewer>(['an IT admin', 'an admin'])(
    '%s may add people and remove them',
    async (viewer) => {
      await open(viewer);
      expect(addPeople()).toBeTruthy();
      expect(remove()).toBeTruthy();
    },
  );

  it.each<Viewer>([
    'a manager of everyone',
    'a manager over this unit',
    'a manager over the unit above',
    'a manager over another unit',
  ])('%s reads the people and is offered no change', async (viewer) => {
    await open(viewer);
    expect(people().getByText('Tomas Lindqvist')).toBeTruthy();
    expect(addPeople()).toBeNull();
    expect(remove()).toBeNull();
  });
});

describe('the way from a unit to changing who manages it', () => {
  const toRoles = () => screen.queryByRole('link', { name: 'Change managers on the Roles page' });

  it.each<Viewer>(['an IT admin', 'an admin'])(
    '%s gets a link to this unit on the Roles page',
    async (viewer) => {
      await open(viewer);
      expect(toRoles()?.getAttribute('href')).toBe(
        `/admin/roles?unit=${TEAM.id}#managers-over-a-unit`,
      );
    },
  );

  it.each<Viewer>([
    'a manager of everyone',
    'a manager over this unit',
    'a manager over the unit above',
    'a manager over another unit',
  ])('%s gets no such link, and the managers are not read for them', async (viewer) => {
    await open(viewer);
    expect(toRoles()).toBeNull();
    expect(fetchManagers).not.toHaveBeenCalled();
  });
});
