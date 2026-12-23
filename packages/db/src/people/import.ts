import { and, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { recordAudit, type AuditEvent, type Transaction } from '../audit.js';
import { changeByHand, isBusy } from '../change-by-hand.js';
import { faultOf, FOREIGN_KEY_VIOLATION } from '../db-fault.js';
import { orgUnitMembers, orgUnits, roleAssignments, users } from '../schema.js';
import { type Database } from '../sign-in.js';
import { openScene, roleNames } from './change.js';
import { type PeopleActor, type PeoplePolicy } from './types.js';

export interface UnitName {
  id: string;
  name: string;
  parentId: string | null;
}

/** Every unit of the organisation by name, to find those a file names. */
export const listUnitNames = (db: Database, organisationId: string): Promise<UnitName[]> =>
  db
    .select({ id: orgUnits.id, name: orgUnits.name, parentId: orgUnits.parentId })
    .from(orgUnits)
    .where(eq(orgUnits.organisationId, organisationId));

// One parameter whatever the number of rows: Postgres takes at most 65,535 in a statement.
const listed = (values: readonly string[]): SQL =>
  sql`(select jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;

/** Those of these emails that nobody new can have: someone's email, or their name in a sync. */
export async function takenEmails(
  db: Database,
  organisationId: string,
  emails: readonly string[],
): Promise<Set<string>> {
  const syncName = sql<string>`lower(coalesce(${users.scimUserName}, ${users.email}))`;
  const rows = await db
    .select({ email: users.email, syncName })
    .from(users)
    .where(
      and(
        eq(users.organisationId, organisationId),
        or(inArray(users.email, listed(emails)), inArray(syncName, listed(emails))),
      ),
    );
  return new Set(rows.flatMap((row) => [row.email, row.syncName]));
}

export interface ImportedPerson {
  email: string;
  displayName: string | null;
  /** A role across the organisation. */
  role?: string;
  unitId?: string;
}

/** `people` decides who may add people, `roles` who may give them roles. */
export interface ImportRules {
  people: PeoplePolicy;
  roles: PeoplePolicy;
}

export interface AddedPerson extends ImportedPerson {
  id: string;
}

/**
 * `gone`: a team was deleted since it was looked up. `busy`: another request is changing the same
 * people. After either, as after any refusal, nothing was written.
 */
export type ImportRefusal = 'not_allowed' | 'role_above_actor' | 'gone' | 'busy';
export type ImportOutcome =
  { ok: true; added: AddedPerson[] } | { ok: false; refused: ImportRefusal };

// Asked again inside the change: a role can be taken from the caller while the file is read.
async function mayImport(
  tx: Transaction,
  actor: PeopleActor,
  rules: ImportRules,
  people: readonly ImportedPerson[],
): Promise<ImportRefusal | undefined> {
  if (!(await openScene(tx, actor, rules.people))) {
    return 'not_allowed';
  }
  const roles = new Set(people.flatMap(({ role }) => role ?? []));
  if (roles.size === 0) {
    return undefined;
  }
  const scene = await openScene(tx, actor, rules.roles);
  if (!scene) {
    return 'not_allowed';
  }
  const { protectedRole, mayAssign } = rules.roles;
  const mine = roleNames(scene.me);
  const all = [...roles].every((role) => role !== protectedRole && mayAssign(mine, role));
  return all ? undefined : 'role_above_actor';
}

// In email order, so two imports of the same people wait for each other and cannot deadlock.
async function addPeople(
  tx: Transaction,
  organisationId: string,
  people: readonly ImportedPerson[],
): Promise<AddedPerson[]> {
  const given = JSON.stringify(people.map(({ email, displayName }) => ({ email, displayName })));
  const { rows } = (await tx.execute(sql`
    insert into users (organisation_id, email, display_name)
    select ${organisationId}::uuid, given."email", given."displayName"
    from jsonb_to_recordset(${given}::jsonb) as given ("email" text, "displayName" text)
    order by given."email"
    on conflict do nothing
    returning id::text as "id", email as "email"`)) as unknown as {
    rows: { id: string; email: string }[];
  };
  const ids = new Map(rows.map(({ id, email }) => [email, id]));
  return people.flatMap((person) => {
    const id = ids.get(person.email);
    return id === undefined ? [] : [{ ...person, id }];
  });
}

const idsWith = (added: readonly AddedPerson[], what: 'role' | 'unitId'): string =>
  JSON.stringify(
    added.filter((person) => person[what]).map((person) => ({ id: person.id, is: person[what] })),
  );

// One statement each: the rules that enrol people run once for it, not once for every person.
async function placePeople(tx: Transaction, organisationId: string, added: readonly AddedPerson[]) {
  await tx.execute(sql`
    insert into ${orgUnitMembers} (organisation_id, org_unit_id, user_id)
    select ${organisationId}::uuid, given."is", given."id"
    from jsonb_to_recordset(${idsWith(added, 'unitId')}::jsonb) as given ("id" uuid, "is" uuid)`);
  await tx.execute(sql`
    insert into ${roleAssignments} (organisation_id, user_id, role)
    select ${organisationId}::uuid, given."id", given."is"
    from jsonb_to_recordset(${idsWith(added, 'role')}::jsonb) as given ("id" uuid, "is" text)`);
}

// The records adding each person by hand leaves.
const recordsOf = ({ id, role, unitId }: AddedPerson): AuditEvent[] => [
  { action: 'person.created', targetId: id, details: {} },
  ...(role ? [{ action: 'role.given', targetId: id, details: { role } } as const] : []),
  ...(unitId ? [{ action: 'unit.member_added', targetId: id, details: { unitId } } as const] : []),
];

/**
 * Adds these people, all in one transaction, with their role and their place. Someone who is here
 * already is left as they are, also one who was added a moment ago: a second import of the same
 * people adds nobody. `existing` is how many the file held besides, for the record.
 */
export async function importPeople(
  db: Database,
  actor: PeopleActor,
  rules: ImportRules,
  { people, existing }: { people: readonly ImportedPerson[]; existing: number },
): Promise<ImportOutcome> {
  const { organisationId } = actor;
  try {
    return await changeByHand(db, async (tx) => {
      const refused = await mayImport(tx, actor, rules, people);
      if (refused) {
        return { ok: false, refused };
      }
      const added = await addPeople(tx, organisationId, people);
      if (added.length === 0) {
        return { ok: true, added };
      }
      await placePeople(tx, organisationId, added);
      const counts = {
        added: String(added.length),
        existing: String(existing + people.length - added.length),
      };
      await recordAudit(tx, actor, [
        { action: 'person.imported', targetId: organisationId, details: counts },
        ...added.flatMap(recordsOf),
      ]);
      return { ok: true, added };
    });
  } catch (err) {
    if (isBusy(err)) {
      return { ok: false, refused: 'busy' };
    }
    if (faultOf(err).code === FOREIGN_KEY_VIOLATION) {
      return { ok: false, refused: 'gone' };
    }
    throw err;
  }
}
