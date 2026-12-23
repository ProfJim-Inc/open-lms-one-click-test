import type { OrgUnit, OrgUnitMember, UnitRoleHolder } from '@open-lms/contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { navigation } from './next-navigation';
import { fakeTreeApi, type FakeTreeApi } from './org-tree-api';
import { renderInTheme } from './render';
import { OrgScreen } from '../app/admin/(shell)/organisation/_tree/OrgScreen';
import type { UnitView } from '../app/admin/(shell)/organisation/_unit/load';
import { UnitCard } from '../app/admin/(shell)/organisation/_unit/UnitCard';

export interface Shown {
  user: ReturnType<typeof userEvent.setup>;
  api: FakeTreeApi;
}
interface ShowOptions {
  canManage?: boolean;
  /** Whether the viewer may place people in units and remove them. */
  managesPeople?: boolean;
  unit?: OrgUnit;
  members?: OrgUnitMember[];
  /** Who manages the chosen unit, for a viewer who may see that; left out, they may not. */
  managers?: UnitRoleHolder[];
}

function viewOf(api: FakeTreeApi, managers?: UnitRoleHolder[]): UnitView {
  const id = new URLSearchParams(navigation.search).get('unit');
  const unit = api.units.find((candidate) => candidate.id === id);
  if (id === null) {
    return { kind: 'none' };
  }
  return unit
    ? {
        kind: 'unit',
        unit,
        members: {
          ok: true,
          data: {
            items: api.members.slice(0, 25),
            nextCursor: api.members.length > 25 ? '25' : null,
          },
        },
        managers: managers ? { ok: true, data: { items: managers, nextCursor: null } } : null,
      }
    : { kind: 'problem', problem: 'not_found', requestId: null };
}

/** The whole section over a fake tree: choosing a unit changes the address and the page, as Next.js does. */
export function show(units: OrgUnit[], options: ShowOptions = {}): Shown {
  const { canManage = true, managesPeople = false, unit, members, managers } = options;
  const api = fakeTreeApi(units, members);
  navigation.search = unit ? `unit=${unit.id}` : '';
  const top = units.filter(({ parentId }) => !units.some(({ id }) => id === parentId));
  const first = {
    ok: true as const,
    data: { items: top.slice(0, 25), nextCursor: top.length > 25 ? '25' : null },
  };
  const ui = () => (
    <OrgScreen title="Teams" first={first} canManage={canManage}>
      <UnitCard view={viewOf(api, managers)} seesPeople managesPeople={managesPeople} />
    </OrgScreen>
  );
  const { rerender } = renderInTheme(ui());
  navigation.push.mockImplementation((href: string) => {
    navigation.search = href.split('?')[1] ?? '';
    rerender(ui());
  });
  navigation.refresh.mockImplementation(() => rerender(ui()));
  return { user: userEvent.setup(), api };
}

export const tree = () => screen.getByRole('tree', { name: 'Organisation tree' });
export const rows = () => within(tree()).getAllByRole('treeitem');
/** The names the rows show; the first thing in a row is its arrow. */
export const names = () => rows().map((row) => row.children[1]?.textContent);
export const row = (name: string) =>
  within(tree()).getByRole('treeitem', { name: new RegExp(`^${name}`) });
