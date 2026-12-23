import { sql, type SQL } from 'drizzle-orm';
import { type Database } from '../sign-in.js';
import { retryOnDeadlock } from './failures.js';
import { sourceOfGroup } from './read.js';
import { type AddedMembers, type RemovedMembers } from './types.js';

type Writer = 'manual' | 'scim';

// Each id once, as Postgres writes it, so the rows that come back can be matched to what was asked.
const distinct = (ids: string[]): string[] => [...new Set(ids.map((id) => id.toLowerCase()))];

// Sent as one value: Drizzle would turn a list into one parameter for each id.
const listOf = (ids: string[]): SQL => sql`${`{${ids.join(',')}}`}::uuid[]`;
const asked = (ids: string[]): SQL =>
  sql`asked as (select id from unnest(${listOf(ids)}) as given (id))`;

// Not a join with "asked": for people Postgres has no statistics on yet, as at a first sync, it
// plans that join for one person and then compares every person with every id.
const isAsked = (column: SQL, ids: string[]): SQL => sql`${column} = any (${listOf(ids)})`;

/**
 * How many people are in a group that is about to be deleted. Nobody leaves it before the
 * transaction ends: the rows are locked in the order a removal locks them, after the group itself,
 * which the caller has locked already so that nobody comes in either.
 */
export async function lockAndCountMembers(tx: Database, groupId: string): Promise<number> {
  const { rows } = (await tx.execute(sql`
    select count(distinct held.user_id)::int as members
    from (
      select m.user_id from group_members m
      where m.group_id = ${groupId}::uuid
      order by m.user_id
      for update of m
    ) held`)) as unknown as { rows: { members: number }[] };
  return rows[0].members;
}

// With nobody asked for, the statement has no row to say whether there is such a group.
async function nobodyAsked<T>(db: Database, organisationId: string, groupId: string, answer: T) {
  return (await sourceOfGroup(db, organisationId, groupId)) === undefined ? undefined : answer;
}

async function rowsOf<T>(db: Database, statement: SQL): Promise<Map<string, T>> {
  const { rows } = (await db.execute(statement)) as unknown as { rows: (T & { id: string })[] };
  return new Map(rows.map((row) => [row.id, row]));
}

interface AddRow {
  group_found: boolean;
  status: string | null;
  written: boolean;
  held: boolean;
}

/**
 * One statement for the whole list. The group and the people are locked against deletion first,
 * so a delete at the same moment is either seen (no such group, no such person) or waits: the
 * foreign keys are never refused. Rows go in by id, so two overlapping lists cannot block each
 * other. A row that is already there is left as it is, which is what makes a repeat harmless.
 */
function addStatement(organisationId: string, groupId: string, ids: string[], source: Writer): SQL {
  return sql`
    with ${asked(ids)},
    grp as (
      select g.id from groups g
      where g.id = ${groupId}::uuid and g.organisation_id = ${organisationId}::uuid
      for key share
    ),
    people as (
      select u.id, u.status from users u
      where u.organisation_id = ${organisationId}::uuid and ${isAsked(sql`u.id`, ids)}
        ${source === 'scim' ? sql`and u.scim_deleted_at is null` : sql``}
      order by u.id
      ${source === 'scim' ? sql`for share of u` : sql`for key share of u`}
    ),
    held as (
      select m.user_id from group_members m
      where m.group_id in (select id from grp) and m.source = ${source} and m.source_id = ''
        and ${isAsked(sql`m.user_id`, ids)}
    ),
    written as (
      insert into group_members (group_id, user_id, organisation_id, source)
      select grp.id, people.id, ${organisationId}::uuid, ${source}
      from grp cross join people
      where people.status <> 'deactivated'
      order by people.id
      on conflict do nothing
      returning user_id
    )
    select asked.id, people.status, written.user_id is not null as written,
      held.user_id is not null as held, exists (select 1 from grp) as group_found
    from asked
    left join people on people.id = asked.id
    left join written on written.user_id = asked.id
    left join held on held.user_id = asked.id`;
}

/**
 * Adds people to a group by hand. Answers nothing when the organisation has no such group.
 * An id of another organisation is told apart from an id nobody has nowhere in the answer.
 */
export function addGroupMembers(
  db: Database,
  organisationId: string,
  groupId: string,
  personIds: string[],
): Promise<AddedMembers | undefined> {
  return retryOnDeadlock(() => addMembersFrom(db, organisationId, groupId, personIds, 'manual'));
}

export async function addMembersFrom(
  db: Database,
  organisationId: string,
  groupId: string,
  personIds: string[],
  source: Writer,
): Promise<AddedMembers | undefined> {
  const ids = distinct(personIds);
  if (ids.length === 0) {
    const nothing: AddedMembers = { added: [], alreadyMembers: [], notAdded: [] };
    return nobodyAsked(db, organisationId, groupId, nothing);
  }
  const rows = await rowsOf<AddRow>(db, addStatement(organisationId, groupId, ids, source));
  const answer: AddedMembers = { added: [], alreadyMembers: [], notAdded: [] };
  for (const personId of ids) {
    const row = rows.get(personId);
    if (!row?.group_found) {
      return undefined;
    }
    if (row.status === null) {
      answer.notAdded.push({ personId, reason: 'not_found' });
    } else if (row.written) {
      answer.added.push(personId);
    } else if (row.held || row.status !== 'deactivated') {
      // Not written and not deactivated: the row was already there, or was added this instant.
      answer.alreadyMembers.push(personId);
    } else {
      answer.notAdded.push({ personId, reason: 'deactivated' });
    }
  }
  return answer;
}

interface RemoveRow {
  group_found: boolean;
  removed: boolean;
  sources: string[] | null;
}

/**
 * One statement for the whole list. Only this writer’s rows are deleted, locked by id first
 * so two overlapping lists cannot block each other. What another writer added stays.
 */
function removeStatement(
  organisationId: string,
  groupId: string,
  ids: string[],
  source: Writer,
): SQL {
  return sql`
    with ${asked(ids)},
    grp as (
      select g.id from groups g
      where g.id = ${groupId}::uuid and g.organisation_id = ${organisationId}::uuid
    ),
    doomed as (
      select m.user_id from group_members m
      where m.group_id in (select id from grp) and m.source = ${source} and m.source_id = ''
        and ${isAsked(sql`m.user_id`, ids)}
      order by m.user_id
      for update of m
    ),
    removed as (
      delete from group_members m
      where m.group_id in (select id from grp) and m.source = ${source} and m.source_id = ''
        and m.user_id in (select user_id from doomed)
      returning m.user_id
    ),
    kept as (
      select m.user_id, array_agg(distinct m.source order by m.source) as sources
      from group_members m
      where m.group_id in (select id from grp) and (m.source <> ${source} or m.source_id <> '')
        and ${isAsked(sql`m.user_id`, ids)}
      group by m.user_id
    )
    select asked.id, removed.user_id is not null as removed, kept.sources,
      exists (select 1 from grp) as group_found
    from asked
    left join removed on removed.user_id = asked.id
    left join kept on kept.user_id = asked.id`;
}

/**
 * Removes people's hand memberships. Answers nothing when the organisation has no such group.
 * A person from another organisation can never be a member, so `notMembers` says nothing of them.
 */
export function removeGroupMembers(
  db: Database,
  organisationId: string,
  groupId: string,
  personIds: string[],
): Promise<RemovedMembers | undefined> {
  return retryOnDeadlock(async () => {
    const outcome = await removeMembersFrom(db, organisationId, groupId, personIds, 'manual');
    return outcome?.answer;
  });
}

export interface RemovalOutcome {
  answer: RemovedMembers;
  /** Whose membership by this writer is gone, those another writer still holds included. */
  taken: string[];
}

export async function removeMembersFrom(
  db: Database,
  organisationId: string,
  groupId: string,
  personIds: string[],
  source: Writer,
): Promise<RemovalOutcome | undefined> {
  const ids = distinct(personIds);
  if (ids.length === 0) {
    const nothing: RemovedMembers = { removed: [], stillMembers: [], notMembers: [] };
    return nobodyAsked(db, organisationId, groupId, { answer: nothing, taken: [] });
  }
  const rows = await rowsOf<RemoveRow>(db, removeStatement(organisationId, groupId, ids, source));
  const answer: RemovedMembers = { removed: [], stillMembers: [], notMembers: [] };
  for (const personId of ids) {
    const row = rows.get(personId);
    if (!row?.group_found) {
      return undefined;
    }
    if (row.sources) {
      answer.stillMembers.push({ personId, sources: row.sources });
    } else if (row.removed) {
      answer.removed.push(personId);
    } else {
      answer.notMembers.push(personId);
    }
  }
  return { answer, taken: ids.filter((id) => rows.get(id)?.removed) };
}
