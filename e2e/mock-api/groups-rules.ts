// The groups API's rules, in the order the real one checks them (packages/db/src/groups and
// apps/api/src/groups). Typed against the contracts, so a changed shape fails type-check.
import { randomUUID } from 'node:crypto';
import type {
  Group,
  GROUP_LIMITS as ContractLimits,
  GroupMember,
  GroupMembersAdded,
  GroupMembersPage,
  GroupMembersRemoved,
  GroupsOfPersonPage,
  GroupsPage,
  Person,
} from '@open-lms/contracts';
import type { MockGroup, MockMembership } from './groups-data.ts';
import { BY_HAND, encodeCursor, found, order, sortNameOf, type Position } from './people-rules.ts';

export const GROUP_LIMITS = {
  name: 200,
  description: 2000,
  search: 100,
  pageSize: 100,
  defaultPageSize: 25,
  cursor: 4096,
  batch: 500,
} as const satisfies typeof ContractLimits;

export interface GroupsFilter {
  q?: string;
  limit: number;
  after?: Position;
}
export interface GroupFields {
  name?: string;
  description?: string | null;
}
export type GroupRefusal = 'not_found' | 'name_taken' | 'not_manual' | 'in_use';
export type GroupOutcome = { ok: true; group: Group } | { ok: false; refused: GroupRefusal };

const refused = (reason: GroupRefusal): GroupOutcome => ({ ok: false, refused: reason });
const groupPosition = ({ id, name }: MockGroup): Position => ({ sortName: name.toLowerCase(), id });

export const toGroup = ({ members, inUse: _inUse, ...group }: MockGroup): Group => ({
  ...group,
  memberCount: members.length,
});

/** One page of `rows` in order, and where the next one starts. */
function pageOf<T>(
  rows: readonly T[],
  { limit, after }: GroupsFilter,
  positionOf: (row: T) => Position,
  encode: (position: Position) => string = encodeCursor,
): { items: T[]; nextCursor: string | null } {
  const rest = rows
    .filter((row) => after === undefined || order(positionOf(row), after) > 0)
    .sort((a, b) => order(positionOf(a), positionOf(b)));
  const items = rest.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: last && rest.length > limit ? encode(positionOf(last)) : null,
  };
}

export function listGroups(groups: readonly MockGroup[], filter: GroupsFilter): GroupsPage {
  const term = filter.q?.toLowerCase() ?? '';
  const matching = groups.filter((group) => group.name.toLowerCase().includes(term));
  const { items, nextCursor } = pageOf(matching, filter, groupPosition);
  return { items: items.map(toGroup), nextCursor };
}

/** The groups one person is in, by name. */
export function listGroupsOf(
  groups: readonly MockGroup[],
  personId: string,
  filter: GroupsFilter,
): GroupsOfPersonPage {
  const theirs = groups.filter((group) => group.members.some((one) => one.personId === personId));
  const { items, nextCursor } = pageOf(theirs, filter, groupPosition);
  return {
    items: items.flatMap(({ id, name, members }) =>
      members
        .filter((one) => one.personId === personId)
        .map(({ sources, addedAt }) => ({ id, name, sources, addedAt })),
    ),
    nextCursor,
  };
}

const nameTaken = (groups: readonly MockGroup[], name: string, except?: string): boolean =>
  groups.some((group) => group.id !== except && group.name.toLowerCase() === name.toLowerCase());

export function createGroup(
  groups: MockGroup[],
  given: GroupFields & { name: string },
  now: string,
): GroupOutcome {
  if (nameTaken(groups, given.name)) {
    return refused('name_taken');
  }
  const group: MockGroup = {
    id: randomUUID(),
    name: given.name,
    description: given.description ?? null,
    source: BY_HAND,
    members: [],
    createdAt: now,
    updatedAt: now,
  };
  groups.push(group);
  return { ok: true, group: toGroup(group) };
}

export function updateGroup(
  groups: readonly MockGroup[],
  id: string,
  given: GroupFields,
  now: string,
): GroupOutcome {
  const group = groups.find((candidate) => candidate.id === id);
  if (!group) {
    return refused('not_found');
  }
  if (group.source !== BY_HAND) {
    return refused('not_manual');
  }
  if (given.name !== undefined && nameTaken(groups, given.name, id)) {
    return refused('name_taken');
  }
  group.name = given.name ?? group.name;
  group.description = given.description === undefined ? group.description : given.description;
  group.updatedAt = now;
  return { ok: true, group: toGroup(group) };
}

export function deleteGroup(groups: MockGroup[], id: string): GroupRefusal | 'deleted' {
  const index = groups.findIndex((candidate) => candidate.id === id);
  const group = groups[index];
  if (!group) {
    return 'not_found';
  }
  if (group.source !== BY_HAND) {
    return 'not_manual';
  }
  if (group.inUse) {
    return 'in_use';
  }
  groups.splice(index, 1);
  return 'deleted';
}

function toMember(membership: MockMembership, people: readonly Person[]): GroupMember[] {
  const person = people.find((candidate) => candidate.id === membership.personId);
  return person
    ? [
        {
          id: person.id,
          email: person.email,
          displayName: person.displayName,
          status: person.status,
          sources: membership.sources,
          addedAt: membership.addedAt,
        },
      ]
    : [];
}

const memberPosition = (person: Pick<Person, 'id' | 'displayName' | 'email'>): Position => ({
  sortName: sortNameOf(person),
  id: person.id,
});

// Only the id, as in the real API, so no name or email ends up in an address.
const encodeMember = (id: string): string =>
  Buffer.from(JSON.stringify([id])).toString('base64url');

/** Where a members cursor points: nowhere once its person is gone. */
export const memberPositionIn =
  (people: readonly Person[]) =>
  (cursor: string): Position | undefined => {
    const person = people.find(({ id }) => encodeMember(id) === cursor);
    return person && memberPosition(person);
  };

export function listMembers(
  group: MockGroup,
  people: readonly Person[],
  filter: GroupsFilter,
): GroupMembersPage {
  const members = group.members
    .flatMap((membership) => toMember(membership, people))
    .filter((member) => found(member, filter.q));
  return pageOf(members, filter, memberPosition, ({ id }) => encodeMember(id));
}

/** Adds by hand, to a synced group too: the real API leaves that choice to the page. */
export function addMembers(
  group: MockGroup,
  people: readonly Person[],
  personIds: readonly string[],
  now: string,
): GroupMembersAdded {
  const outcome: GroupMembersAdded = { added: [], alreadyMembers: [], notAdded: [] };
  for (const personId of personIds) {
    const status = people.find((person) => person.id === personId)?.status;
    const membership = group.members.find((candidate) => candidate.personId === personId);
    if (status === undefined) {
      outcome.notAdded.push({ personId, reason: 'not_found' });
    } else if (membership?.sources.includes(BY_HAND)) {
      outcome.alreadyMembers.push(personId);
    } else if (status === 'deactivated') {
      outcome.notAdded.push({ personId, reason: status });
    } else {
      outcome.added.push(personId);
      if (membership) {
        membership.sources.push(BY_HAND);
      } else {
        group.members.push({ personId, sources: [BY_HAND], addedAt: now });
      }
    }
  }
  return outcome;
}

export function removeMembers(group: MockGroup, personIds: readonly string[]): GroupMembersRemoved {
  const outcome: GroupMembersRemoved = { removed: [], stillMembers: [], notMembers: [] };
  for (const personId of personIds) {
    const membership = group.members.find((candidate) => candidate.personId === personId);
    const kept = membership?.sources.filter((source) => source !== BY_HAND) ?? [];
    if (!membership) {
      outcome.notMembers.push(personId);
    } else if (kept.length > 0) {
      membership.sources = kept;
      outcome.stillMembers.push({ personId, sources: kept });
    } else {
      group.members = group.members.filter((candidate) => candidate !== membership);
      outcome.removed.push(personId);
    }
  }
  return outcome;
}
