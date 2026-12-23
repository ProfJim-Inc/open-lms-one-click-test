import { and, eq } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { changeByHand, isBusy } from '../change-by-hand.js';
import { addUnitMember } from '../org-unit-held.js';
import { openScene, roleNames } from '../people/change.js';
import { createPerson } from '../people/edit.js';
import { rolesOf } from '../people/read.js';
import { giveRole } from '../people/roles.js';
import { type PeopleActor } from '../people/types.js';
import { orgUnits, users } from '../schema.js';
import { type Database } from '../sign-in.js';
import { replaceInviteLink } from './change.js';
import { isWaiting, issueLink, recordInvited } from './link.js';
import {
  type BatchOutcome,
  type BatchRefusal,
  type DeactivatedHolder,
  type InviteBatch,
  type InvitedRow,
  type InviteRules,
  type NewInvite,
  type NewLink,
} from './types.js';

// Thrown to undo everything written so far; nothing else leaves the transaction this way.
class Refused extends Error {
  constructor(readonly reason: BatchRefusal) {
    super(reason);
  }
}

interface Scene {
  tx: Transaction;
  actor: PeopleActor;
  rules: InviteRules;
  batch: InviteBatch;
}

async function unitExists(tx: Transaction, organisationId: string, unitId: string) {
  const [unit] = await tx
    .select({ id: orgUnits.id })
    .from(orgUnits)
    .where(and(eq(orgUnits.id, unitId), eq(orgUnits.organisationId, organisationId)));
  return unit !== undefined;
}

// Asked before the first write, so a role or unit that cannot be given costs nothing to undo.
async function checkFirst({ tx, actor, rules, batch }: Scene): Promise<void> {
  if (!(await openScene(tx, actor, rules.people))) {
    throw new Refused('not_allowed');
  }
  if (batch.role !== undefined) {
    const mine = await openScene(tx, actor, rules.roles);
    if (!mine) {
      throw new Refused('not_allowed');
    }
    if (!rules.roles.mayAssign(roleNames(mine.me), batch.role)) {
      throw new Refused('role_above_actor');
    }
  }
  if (batch.unitId !== undefined && !(await unitExists(tx, actor.organisationId, batch.unitId))) {
    throw new Refused('unit_not_found');
  }
}

async function holderOf(tx: Transaction, organisationId: string, email: string) {
  const [row] = await tx
    .select()
    .from(users)
    .where(and(eq(users.organisationId, organisationId), eq(users.email, email)));
  return row;
}

// The same steps as giving a role and placing a person by hand, so their rules and records apply.
async function giveWhatGoesWith({ tx, actor, rules, batch }: Scene, userId: string) {
  if (batch.role !== undefined) {
    const given = await giveRole(tx, actor, rules.roles, userId, batch.role);
    if (!given.ok) {
      throw new Refused(given.refused);
    }
  }
  if (batch.unitId !== undefined) {
    const placed = await addUnitMember(tx, actor, { unitId: batch.unitId, userId });
    if ('refused' in placed) {
      throw new Refused(placed.refused);
    }
  }
}

const linkOf = ({ batch }: Scene, { tokenHash }: NewInvite): NewLink => ({
  tokenHash,
  now: batch.now,
  expiresAt: batch.expiresAt,
  minGapMs: batch.minGapMs,
});

type Holder = Awaited<ReturnType<typeof holderOf>>;

// The sign-in id is the only trace of an earlier sign-in: what reactivating goes by too.
async function deactivatedHolder(
  { tx, actor, rules }: Scene,
  row: NonNullable<Holder>,
): Promise<DeactivatedHolder> {
  const held = await rolesOf(tx, actor.organisationId, [actor.id, row.id]);
  const names = (id: string): string[] => (held.get(id) ?? []).map(({ role }) => role);
  return {
    signedIn: row.externalId !== null,
    manageable: rules.people.mayManage(names(actor.id), names(row.id)),
  };
}

// No row: the address is taken as a sync's user name and is nobody's email.
async function knownAs(scene: Scene, email: string, row: Holder): Promise<InvitedRow> {
  const known: InvitedRow = { email, outcome: 'already_member' };
  if (!row) {
    return known;
  }
  return row.status === 'deactivated'
    ? { ...known, personId: row.id, deactivated: await deactivatedHolder(scene, row) }
    : { ...known, personId: row.id };
}

/**
 * Someone has the address. A person still waiting to sign in gets their invite, or a new link
 * for it; anyone else, or one the inviter may not change or invited a moment ago, is left alone.
 */
async function inviteKnown(scene: Scene, invite: NewInvite): Promise<InvitedRow> {
  const { tx, actor, rules } = scene;
  const { email } = invite;
  const row = await holderOf(tx, actor.organisationId, email);
  const known = await knownAs(scene, email, row);
  if (!row || !isWaiting({ row })) {
    return known;
  }
  const sent = await replaceInviteLink(tx, actor, rules.people, row.id, linkOf(scene, invite));
  if (!sent.ok) {
    return known;
  }
  await giveWhatGoesWith(scene, row.id);
  const { inviteId } = sent.invite;
  return { email, outcome: 'invited', personId: row.id, inviteId, wasWaiting: true };
}

async function inviteOne(scene: Scene, invite: NewInvite): Promise<InvitedRow> {
  const { tx, actor, rules } = scene;
  const { email } = invite;
  // No name: sign-in gives a person theirs only while none is saved.
  const made = await createPerson(tx, actor, rules.people, { email, displayName: null });
  if (!made.ok) {
    if (made.refused !== 'email_taken') {
      throw new Refused(made.refused);
    }
    return inviteKnown(scene, invite);
  }
  const row = await holderOf(tx, actor.organisationId, made.person.email);
  const sent = await issueLink(tx, actor, row, linkOf(scene, invite));
  if (!sent.ok) {
    throw new Refused('not_allowed');
  }
  // "Added a person" alone would not say a link went out: every link made leaves this record.
  await recordInvited(tx, actor, row.id);
  await giveWhatGoesWith(scene, row.id);
  return { email, outcome: 'invited', personId: row.id, inviteId: sent.invite.inviteId };
}

// Written in address order: two requests with the same addresses then wait for each other in
// one direction and cannot deadlock. Answered in the order given.
async function inviteAll(scene: Scene): Promise<InvitedRow[]> {
  const { invites } = scene.batch;
  const byEmail = new Map<string, InvitedRow>();
  for (const invite of [...invites].sort((a, b) => (a.email < b.email ? -1 : 1))) {
    byEmail.set(invite.email, await inviteOne(scene, invite));
  }
  return invites.flatMap(({ email }) => byEmail.get(email) ?? []);
}

/**
 * Adds each new address as an invited person with their role, their place and their invite, in
 * one transaction. An address someone already has is reported, and invited only if that person
 * is still waiting to sign in.
 */
export async function createInvites(
  db: Database,
  actor: PeopleActor,
  rules: InviteRules,
  batch: InviteBatch,
): Promise<BatchOutcome> {
  try {
    return await changeByHand(db, async (tx) => {
      const scene = { tx, actor, rules, batch };
      await checkFirst(scene);
      return { ok: true, rows: await inviteAll(scene) };
    });
  } catch (err) {
    if (err instanceof Refused) {
      return { ok: false, refused: err.reason };
    }
    if (isBusy(err)) {
      return { ok: false, refused: 'busy' };
    }
    throw err;
  }
}
