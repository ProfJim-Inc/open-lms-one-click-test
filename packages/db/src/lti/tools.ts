import { isDeepStrictEqual } from 'node:util';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { type LtiToolField } from '../audit-lti.js';
import { recordAudit, type Transaction } from '../audit.js';
import { openScene } from '../people/change.js';
import { type PeopleActor, type PeoplePolicy } from '../people/types.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';

const { courses, ltiAccessTokens, ltiTools } = schema;

export type LtiToolRow = typeof ltiTools.$inferSelect;
export type LtiToolValues = Pick<
  typeof ltiTools.$inferInsert,
  | 'name'
  | 'loginUrl'
  | 'redirectUris'
  | 'jwksUrl'
  | 'publicJwk'
  | 'targetLinkUri'
  | 'custom'
  | 'allowedFields'
>;

const FIELDS: readonly LtiToolField[] = [
  'name',
  'loginUrl',
  'redirectUris',
  'jwksUrl',
  'publicJwk',
  'targetLinkUri',
  'custom',
  'allowedFields',
];
const KEY_FIELDS: readonly LtiToolField[] = ['jwksUrl', 'publicJwk'];

const live = (organisationId: string) =>
  and(eq(ltiTools.organisationId, organisationId), isNull(ltiTools.removedAt));

export function listLtiTools(db: Database, organisationId: string): Promise<LtiToolRow[]> {
  return db
    .select()
    .from(ltiTools)
    .where(live(organisationId))
    .orderBy(asc(sql`lower(${ltiTools.name})`), asc(ltiTools.id));
}

export async function findLtiTool(
  db: Database | Transaction,
  organisationId: string,
  id: string,
): Promise<LtiToolRow | undefined> {
  const [tool] = await db
    .select()
    .from(ltiTools)
    .where(and(live(organisationId), eq(ltiTools.id, id)));
  return tool;
}

/**
 * A live tool of the organisation, held until the transaction ends so that its removal, which
 * looks for courses using it, waits for the course being written.
 */
export async function holdLiveLtiTool(
  tx: Transaction,
  organisationId: string,
  id: string,
): Promise<Pick<LtiToolRow, 'id' | 'targetLinkUri'> | undefined> {
  const [tool] = await tx
    .select({ id: ltiTools.id, targetLinkUri: ltiTools.targetLinkUri })
    .from(ltiTools)
    .where(and(live(organisationId), eq(ltiTools.id, id)))
    .for('key share');
  return tool;
}

/** The tool behind a client id, in any organisation: a token request names only that. */
export async function findLtiToolByClientId(
  db: Database,
  clientId: string,
): Promise<LtiToolRow | undefined> {
  const [tool] = await db
    .select()
    .from(ltiTools)
    .where(and(eq(ltiTools.clientId, clientId), isNull(ltiTools.removedAt)));
  return tool;
}

export function createLtiTool(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  values: LtiToolValues,
): Promise<LtiToolRow | undefined> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return undefined;
    }
    const [tool] = await tx
      .insert(ltiTools)
      .values({ ...values, organisationId: actor.organisationId })
      .returning();
    await recordAudit(tx, actor, { action: 'lti_tool.registered', targetId: tool.id, details: {} });
    return tool;
  });
}

function changedFields(before: LtiToolRow, changes: Partial<LtiToolValues>): LtiToolField[] {
  return FIELDS.filter(
    (field) => field in changes && !isDeepStrictEqual(changes[field], before[field]),
  );
}

// Tokens were issued on the old key's word; a new key means the tool proves itself again.
async function dropTokens(tx: Transaction, toolId: string): Promise<void> {
  await tx.delete(ltiAccessTokens).where(eq(ltiAccessTokens.toolId, toolId));
}

export type LtiToolChange =
  { status: 'changed'; tool: LtiToolRow } | { status: 'not_allowed' } | { status: 'not_found' };

export function changeLtiTool(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
  changes: Partial<LtiToolValues>,
): Promise<LtiToolChange> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return { status: 'not_allowed' };
    }
    const [before] = await tx
      .select()
      .from(ltiTools)
      .where(and(live(actor.organisationId), eq(ltiTools.id, id)))
      .for('update');
    if (!before) {
      return { status: 'not_found' };
    }
    const changed = changedFields(before, changes);
    if (changed.length === 0) {
      return { status: 'changed', tool: before };
    }
    const [tool] = await tx.update(ltiTools).set(changes).where(eq(ltiTools.id, id)).returning();
    if (changed.some((field) => KEY_FIELDS.includes(field))) {
      await dropTokens(tx, id);
    }
    await recordAudit(tx, actor, {
      action: 'lti_tool.changed',
      targetId: id,
      details: { changed },
    });
    return { status: 'changed', tool };
  });
}

/** `in_use`: a course launches it; detach it first, so no learner meets a dead launch. */
export type LtiToolRemoval = 'removed' | 'in_use' | 'not_allowed' | 'not_found';

export function removeLtiTool(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
): Promise<LtiToolRemoval> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return 'not_allowed';
    }
    const target = and(live(actor.organisationId), eq(ltiTools.id, id));
    const [locked] = await tx.select().from(ltiTools).where(target).for('update');
    if (!locked) {
      return 'not_found';
    }
    const [used] = await tx
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.ltiToolId, id))
      .limit(1);
    if (used) {
      return 'in_use';
    }
    await tx
      .update(ltiTools)
      .set({ removedAt: sql`now()` })
      .where(eq(ltiTools.id, id));
    await dropTokens(tx, id);
    await recordAudit(tx, actor, { action: 'lti_tool.removed', targetId: id, details: {} });
    return 'removed';
  });
}
