import { and, eq } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { changePerson, type Step } from './change.js';
import { editStep } from './edit.js';
import { type Outcome, type PeopleActor, type PeoplePolicy } from './types.js';

const { users } = schema;

type NameOrigin = Pick<
  typeof users.$inferSelect,
  'source' | 'sourceId' | 'scimUserName' | 'scimName'
>;

// The next sync would put the directory's name back. One that took over a person added by hand
// can leave `source` as it was, so what it wrote counts too.
const isFromDirectory = ({ source, sourceId, scimUserName, scimName }: NameOrigin): boolean =>
  source !== 'manual' || sourceId !== null || scimUserName !== null || scimName !== null;

export interface OwnName {
  displayName: string | null;
  /** False when a directory gives the name. */
  canChange: boolean;
}

export async function findOwnName(
  db: Database,
  me: Pick<PeopleActor, 'id' | 'organisationId'>,
): Promise<OwnName | undefined> {
  const [row] = await db
    .select({
      displayName: users.displayName,
      source: users.source,
      sourceId: users.sourceId,
      scimUserName: users.scimUserName,
      scimName: users.scimName,
    })
    .from(users)
    .where(and(eq(users.id, me.id), eq(users.organisationId, me.organisationId)));
  return row && { displayName: row.displayName, canChange: !isFromDirectory(row) };
}

// Needs no role. It is only ever used with the actor as the target, and gives no say over roles.
const OVER_ONESELF: PeoplePolicy = {
  mayAct: () => true,
  mayManage: () => true,
  mayAssign: () => false,
  canManageRoles: () => false,
  protectedRole: '',
};

const ownNameStep =
  (displayName: string): Step =>
  async (scene, target) =>
    isFromDirectory(target.row) ? 'name_from_directory' : editStep({ displayName })(scene, target);

/** The actor changes their own display name. There is no id to give, so it can be nobody else's. */
export function changeOwnName(
  db: Database,
  actor: PeopleActor,
  displayName: string,
): Promise<Outcome> {
  return changePerson(db, actor, OVER_ONESELF, actor.id, ownNameStep(displayName));
}
