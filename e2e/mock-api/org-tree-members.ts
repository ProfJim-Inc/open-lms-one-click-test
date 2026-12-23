// Placing a person in a unit and removing them, as the real API does
// (apps/api/src/routes/org-unit-members.ts). Changes the token's own copy of the tree.
import { BY_HAND, MADE, type StoredMember, type StoredPerson, type Tree } from './org-tree-data.ts';
import { failure, type Answer } from './org-tree-routes.ts';
import { seedPeople } from './people-data.ts';
import type { MockPerson } from './personas.ts';

const ONE_MEMBER = /^\/org-units\/([^/]+)\/members\/([^/]+)$/;
const CHANGES = ['PUT', 'DELETE'];

interface Asked {
  unitId: string;
  personId: string;
  /** The places the person has in this unit, one for each source. */
  places: StoredMember[];
}

function place(tree: Tree, { unitId, personId, places }: Asked): Answer {
  const known = seedPeople().find(({ id }) => id === personId);
  const person: StoredPerson | undefined = places[0]?.person ?? known;
  if (!person) {
    return failure('not_found');
  }
  if (person.status === 'deactivated') {
    return failure('conflict');
  }
  if (!places.some(({ source }) => source === BY_HAND)) {
    const { id, displayName, email, status } = person;
    tree.members.push({ unitId, person: { id, displayName, email, status }, source: BY_HAND });
  }
  return { status: 200, body: { orgUnitId: unitId, source: BY_HAND, addedAt: MADE } };
}

function remove(tree: Tree, { places }: Asked): Answer {
  if (places.length === 0) {
    return failure('not_found');
  }
  const byHand = places.find(({ source }) => source === BY_HAND);
  const left = places.filter((one) => one !== byHand).map(({ source }) => source);
  if (!byHand) {
    return failure(
      'conflict',
      left.map((source) => ({ path: 'source', message: source })),
    );
  }
  tree.members = tree.members.filter((one) => one !== byHand);
  return { status: 200, body: { remainingSources: left } };
}

/** The answer when this is a change to who is in a unit, or null when it is another request. */
export function changeMember(
  tree: Tree,
  caller: MockPerson,
  method: string,
  pathname: string,
): Answer | null {
  const match = ONE_MEMBER.exec(pathname);
  if (!match || !CHANGES.includes(method)) {
    return null;
  }
  const [, unitId, personId] = match;
  // Across the organisation only: the role over one unit reads its people and no more.
  if (!caller.permissions.includes('people.manage')) {
    return failure('forbidden');
  }
  if (!tree.units.has(unitId)) {
    return failure('not_found');
  }
  const places = tree.members.filter((one) => one.unitId === unitId && one.person.id === personId);
  const asked: Asked = { unitId, personId, places };
  return method === 'PUT' ? place(tree, asked) : remove(tree, asked);
}
