// What the people routes read from the organisation tree, as the real API does: the people a
// manager over units may see (apps/api/src/routes/people.ts), and the roles a person holds over
// units (apps/api/src/routes/people-access.ts).
import type { ListedPerson, Person, PersonUnitRoleList } from '@open-lms/contracts';
import { MADE, type StoredPerson, type Tree } from './org-tree-data.ts';
import { covers, type Scope } from './org-tree-read.ts';
import { factsOf } from './people-facts.ts';
import type { MockPerson } from './personas.ts';

const READ = 'people.read';

const asPerson = ({ id, email, displayName, status }: StoredPerson): Person => ({
  id,
  email,
  displayName,
  status,
  hasSignedIn: status !== 'invited',
  source: 'manual',
  roles: [],
  createdAt: MADE,
  updatedAt: MADE,
  deactivatedAt: status === 'deactivated' ? MADE : null,
  // The tree's people hold no invite: they are read here, and invited through the people routes.
  invite: null,
});

/** The units whose people a caller sees: all of them, or those they hold a role over. */
export const unitsOf = (caller: MockPerson): Scope =>
  caller.permissions.includes(READ)
    ? 'all'
    : (caller.unitRoles ?? [])
        .filter(({ permissions }) => permissions.includes(READ))
        .map(({ orgUnitId }) => orgUnitId);

/**
 * The people a caller sees through a role over units: everyone placed in those units and below,
 * once each. Null for a caller who sees everyone, or holds no such role.
 */
export function peopleOverUnits(caller: MockPerson, tree: Tree): Person[] | null {
  const units = unitsOf(caller);
  if (units === 'all' || units.length === 0) {
    return null;
  }
  const seen = new Map<string, Person>();
  for (const { unitId, person } of tree.members) {
    if (covers(tree, units, unitId)) {
      seen.set(person.id, asPerson(person));
    }
  }
  return [...seen.values()];
}

/** True for a person who holds a role over some unit, so is not only a learner. */
export const holdsUnitRole = (tree: Tree, personId: string): boolean =>
  tree.holders.some(({ person }) => person.id === personId);

/** The roles one person holds over units, by unit name. */
export function unitRolesOf(tree: Tree, personId: string): PersonUnitRoleList {
  const items = tree.holders
    .filter(({ person }) => person.id === personId)
    .flatMap(({ unitId, roles }) =>
      [...new Set(roles.map(({ role }) => role))].map((role) => ({
        orgUnitId: unitId,
        unitName: tree.units.get(unitId)?.name ?? '',
        role,
        sources: roles.filter((held) => held.role === role).map(({ source }) => source),
      })),
    )
    .sort((a, b) => a.unitName.localeCompare(b.unitName));
  return { items, more: false };
}

const TEAMS_SHOWN = 3;

/** A person as the list gives them: with their teams inside the caller's units, and learning. */
export function listed(tree: Tree, units: Scope, person: Person): ListedPerson {
  const facts = factsOf(person);
  const held = tree.members.filter((member) => member.person.id === person.id);
  const placed = held.length > 0 ? held.map(({ unitId }) => unitId) : facts.units;
  const teams = [...new Set(placed)]
    .filter((id) => covers(tree, units, id))
    .map((id) => ({ id, name: tree.units.get(id)?.name ?? '' }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    ...person,
    teams: { items: teams.slice(0, TEAMS_SHOWN), total: teams.length },
    learning: facts.learning,
  };
}
