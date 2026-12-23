import 'server-only';
import {
  CourseParams,
  EnrolmentRuleParams,
  EnrolmentRuleTarget,
  GroupsQuery,
  type EnrolmentRuleDryRun,
  type OrgUnitKind,
} from '@open-lms/contracts';
import { z } from 'zod';
import { createRule, deleteRule, dryRunRule } from '../../../../_api/enrolment-rules';
import { fetchGroups } from '../../../../_api/groups';
import {
  NOTHING,
  PICK_LIMIT,
  searchFor,
  startFor,
  type Found,
  type FoundPage,
} from '../../people/_pick/find';
import { findUnits } from '../../roles/_actions/find-units';
import { failureOf, type Failure } from './outcome';

/** A group, division or team that a course can be assigned to. */
export type Audience =
  | { kind: 'group'; id: string; name: string; memberCount: number }
  /** `path` is the units above it, from the top, as "Sales / North". Empty at the top. */
  | { kind: 'unit'; id: string; name: string; unitKind: OrgUnitKind; path: string };

export type CountResult = ({ kind: 'counted' } & EnrolmentRuleDryRun) | Failure;
/** `created` is false when the course was assigned to them already. */
export type AssignResult = { kind: 'assigned'; created: boolean } | Failure;
export type UnassignResult = { kind: 'done' } | Failure;

const BROKEN = { kind: 'failed', requestId: null } as const;
const GroupSearch = GroupsQuery.shape.q.unwrap();
const GroupCursor = GroupsQuery.shape.cursor.unwrap();

/** Where to read a list on from: its top for null, or not at all. */
const Place = z.union([z.literal('skip'), z.object({ after: z.string().nullable() })]);
const AudiencePlaces = z.object({ groups: Place, units: Place });
export type AudiencePlaces = z.infer<typeof AudiencePlaces>;

/** A page of each list, both in the API's order. */
export type AudiencesFound =
  { kind: 'found'; groups: FoundPage<Audience>; units: FoundPage<Audience> } | { kind: 'failed' };

async function findGroups(text: unknown, after: unknown): Promise<Found<Audience>> {
  const search = searchFor(GroupSearch, text);
  if (search === null) {
    return NOTHING;
  }
  const start = startFor(GroupCursor, after);
  if (start === null) {
    return { kind: 'failed' };
  }
  const query = new URLSearchParams({ ...search, ...start, limit: String(PICK_LIMIT) }).toString();
  const answer = await fetchGroups(query);
  if (!answer.ok) {
    return { kind: 'failed' };
  }
  const items = answer.data.items.map(
    ({ id, name, memberCount }) => ({ kind: 'group', id, name, memberCount }) as const,
  );
  return { kind: 'found', items, next: answer.data.nextCursor };
}

async function findTeams(text: unknown, after: unknown): Promise<Found<Audience>> {
  const found = await findUnits(text, after);
  if (found.kind === 'failed') {
    return found;
  }
  const items = found.items.map(
    ({ id, name, kind, path }) => ({ kind: 'unit', id, name, unitKind: kind, path }) as const,
  );
  return { ...found, items };
}

/**
 * The next groups, divisions and teams whose name holds the text. They are two lists in the API,
 * so each keeps its own place. Half an answer is not an answer.
 */
export async function findAudiences(text: unknown, from: unknown): Promise<AudiencesFound> {
  const places = AudiencePlaces.safeParse(from);
  if (!places.success) {
    return { kind: 'failed' };
  }
  const { groups: groupsAt, units: unitsAt } = places.data;
  const [groups, units] = await Promise.all([
    groupsAt === 'skip' ? NOTHING : findGroups(text, groupsAt.after),
    unitsAt === 'skip' ? NOTHING : findTeams(text, unitsAt.after),
  ]);
  return groups.kind === 'failed' || units.kind === 'failed'
    ? { kind: 'failed' }
    : { kind: 'found', groups, units };
}

function read(courseId: unknown, target: unknown) {
  const course = CourseParams.safeParse({ courseId });
  const who = EnrolmentRuleTarget.safeParse(target);
  return course.success && who.success
    ? { courseId: course.data.courseId, target: who.data }
    : null;
}

/** How many people would get the course, before anything is saved. */
export async function countAssignment(courseId: unknown, target: unknown): Promise<CountResult> {
  const given = read(courseId, target);
  if (given === null) {
    return BROKEN;
  }
  const answer = await dryRunRule(given.courseId, given.target);
  return answer.ok ? { kind: 'counted', ...answer.data } : failureOf(answer);
}

/** Gives the course to everyone in a group or team, now and as they join. */
export async function assignCourse(courseId: unknown, target: unknown): Promise<AssignResult> {
  const given = read(courseId, target);
  if (given === null) {
    return BROKEN;
  }
  const answer = await createRule(given.courseId, given.target);
  return answer.ok ? { kind: 'assigned', created: answer.data.created } : failureOf(answer);
}

/** Takes the course from a group or team. */
export async function unassignCourse(courseId: unknown, ruleId: unknown): Promise<UnassignResult> {
  const params = EnrolmentRuleParams.safeParse({ courseId, ruleId });
  if (!params.success) {
    return BROKEN;
  }
  const answer = await deleteRule(params.data.courseId, params.data.ruleId);
  return answer.ok ? { kind: 'done' } : failureOf(answer);
}
