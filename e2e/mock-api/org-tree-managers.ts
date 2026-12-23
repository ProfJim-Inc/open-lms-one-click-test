// Giving and removing the manager role over one unit, as the real API does
// (apps/api/src/routes/org-unit-roles.ts). Changes the token's own copy of the tree.
import type { Person } from '@open-lms/contracts';
import { BY_HAND, MADE, type StoredHolder, type StoredPerson, type Tree } from './org-tree-data.ts';
import { failure, type Answer } from './org-tree-routes.ts';
import { mayDoMore } from './people-rules.ts';
import type { MockPerson } from './personas.ts';

const ONE_MANAGER = /^\/org-units\/([^/]+)\/roles\/([^/]+)\/people\/([^/]+)$/;
const ROLE = 'manager';

interface Asked {
  unitId: string;
  person: StoredPerson | undefined;
  held: StoredHolder | undefined;
}

function give(tree: Tree, { unitId, person, held }: Asked): Answer {
  if (!person) {
    return failure('not_found');
  }
  if (person.status === 'deactivated') {
    return failure('conflict');
  }
  const { id, displayName, email, status } = person;
  const holder = held ?? { unitId, person: { id, displayName, email, status }, roles: [] };
  const grant = { role: ROLE, source: BY_HAND, givenAt: MADE };
  if (!holder.roles.some(({ source }) => source === BY_HAND)) {
    holder.roles = [...holder.roles, grant];
  }
  if (!held) {
    tree.holders.push(holder);
  }
  return { status: 200, body: grant };
}

function remove(tree: Tree, { held }: Asked): Answer {
  if (!held) {
    return failure('not_found');
  }
  const left = held.roles.filter(({ source }) => source !== BY_HAND);
  if (left.length === held.roles.length) {
    return failure('conflict');
  }
  held.roles = left;
  tree.holders = tree.holders.filter(({ roles }) => roles.length > 0);
  return { status: 200, body: { remainingSources: left.map(({ source }) => source) } };
}

/** One token's organisation as it is now, and who asks. */
export interface ManagerScene {
  tree: Tree;
  /** The people as the test left them: one deactivated or promoted meanwhile is read as that. */
  people: readonly Person[];
  caller: MockPerson;
}

/** The answer when this is a change to who manages a unit, or null when it is another request. */
export function changeManager(
  { tree, people, caller }: ManagerScene,
  method: string,
  pathname: string,
): Answer | null {
  const match = ONE_MANAGER.exec(pathname);
  if (!match) {
    return null;
  }
  const [, unitId, role, personId] = match;
  if (!caller.permissions.includes('roles.manage')) {
    return failure('forbidden');
  }
  if (role !== ROLE) {
    return failure('validation_failed');
  }
  if (!tree.units.has(unitId)) {
    return failure('not_found');
  }
  const person = people.find(({ id }) => id === personId);
  // The rule of every change to a person: nobody changes one who may do more than them.
  if (person && mayDoMore(person, caller.permissions)) {
    return failure('forbidden');
  }
  const asked: Asked = {
    unitId,
    person,
    held: tree.holders.find((one) => one.unitId === unitId && one.person.id === personId),
  };
  return method === 'PUT' ? give(tree, asked) : remove(tree, asked);
}
