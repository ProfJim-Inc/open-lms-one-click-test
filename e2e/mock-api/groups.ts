// The groups routes of the mock API: the same paths, statuses and error codes as the real one
// (apps/api/src/routes/groups.ts and group-members.ts). They share the people routes' state.
import type { ErrorDetail, Permission } from '@open-lms/contracts';
import { failure, invalid, withBody, withId, type Answer } from './answers.ts';
import type { MockGroup } from './groups-data.ts';
import { readGroupChanges, readGroupsQuery, readNewGroup, readPersonIds } from './groups-input.ts';
import {
  addMembers,
  createGroup,
  deleteGroup,
  listGroups,
  listGroupsOf,
  listMembers,
  memberPositionIn,
  removeMembers,
  toGroup,
  updateGroup,
  type GroupOutcome,
  type GroupRefusal,
} from './groups-rules.ts';
import type { Call, Route } from './people.ts';

const READ: Permission = 'people.read';
const MANAGE: Permission = 'people.manage';
const ALL = /^\/groups$/;
const ONE = /^\/groups\/([^/]+)$/;
const NAME_TAKEN: ErrorDetail[] = [{ path: 'body.name', message: 'Another group has this name' }];

const ok = (body: unknown, status = 200): Answer => ({ status, body });
const now = (): string => new Date().toISOString();

function refusalOf(refused: GroupRefusal): Answer {
  if (refused === 'not_found') {
    return failure('not_found');
  }
  return failure('conflict', refused === 'name_taken' ? NAME_TAKEN : undefined);
}
const answerOf = (outcome: GroupOutcome, status = 200): Answer =>
  outcome.ok ? ok(outcome.group, status) : refusalOf(outcome.refused);

const withGroup = (call: Call, parts: string[], run: (group: MockGroup) => Answer): Answer =>
  withId(parts, (id) => {
    const group = call.state.groups.find((candidate) => candidate.id === id);
    return group ? run(group) : failure('not_found');
  });

const LISTS: Route[] = [
  {
    method: 'GET',
    pattern: ALL,
    access: READ,
    run: ({ state, query }) => {
      const filter = readGroupsQuery(query);
      return filter.ok ? ok(listGroups(state.groups, filter.value)) : invalid(filter);
    },
  },
  {
    method: 'GET',
    pattern: ONE,
    access: READ,
    run: (call, parts) => withGroup(call, parts, (group) => ok(toGroup(group))),
  },
  {
    method: 'GET',
    pattern: /^\/groups\/([^/]+)\/members$/,
    access: READ,
    run: (call, parts) => {
      const filter = readGroupsQuery(call.query, memberPositionIn(call.state.people));
      return filter.ok
        ? withGroup(call, parts, (group) => ok(listMembers(group, call.state.people, filter.value)))
        : invalid(filter);
    },
  },
  {
    method: 'GET',
    pattern: /^\/people\/([^/]+)\/groups$/,
    access: READ,
    run: ({ state, query }, parts) => {
      const filter = readGroupsQuery(query);
      return filter.ok
        ? withId(parts, (id) =>
            state.people.some((person) => person.id === id)
              ? ok(listGroupsOf(state.groups, id, filter.value))
              : failure('not_found'),
          )
        : invalid(filter);
    },
  },
];

const CHANGES: Route[] = [
  {
    method: 'POST',
    pattern: ALL,
    access: MANAGE,
    run: ({ state, body }) =>
      withBody(readNewGroup(body), (given) =>
        answerOf(createGroup(state.groups, given, now()), 201),
      ),
  },
  {
    method: 'PATCH',
    pattern: ONE,
    access: MANAGE,
    run: ({ state, body }, parts) =>
      withId(parts, (id) =>
        withBody(readGroupChanges(body), (given) =>
          answerOf(updateGroup(state.groups, id, given, now())),
        ),
      ),
  },
  {
    method: 'DELETE',
    pattern: ONE,
    access: MANAGE,
    run: ({ state }, parts) =>
      withId(parts, (id) => {
        const outcome = deleteGroup(state.groups, id);
        return outcome === 'deleted' ? ok(null, 204) : refusalOf(outcome);
      }),
  },
  {
    method: 'POST',
    pattern: /^\/groups\/([^/]+)\/members\/(add|remove)$/,
    access: MANAGE,
    run: (call, parts) =>
      withBody(readPersonIds(call.body), (ids) =>
        withGroup(call, parts, (group) =>
          ok(
            parts[1] === 'add'
              ? addMembers(group, call.state.people, ids, now())
              : removeMembers(group, ids),
          ),
        ),
      ),
  },
];

export const GROUP_ROUTES: Route[] = [...LISTS, ...CHANGES];
