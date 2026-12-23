import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { reactivatePerson } from '../../people/status.js';
import { personInvites, users } from '../../schema.js';
import { linkFirstSignIn, linkPersonToSubject } from '../../sign-in.js';
import { cancelInvite, replaceInviteLink } from '../change.js';
import { findOpenInvite, invitesOf } from '../read.js';
import {
  aHash,
  inviteOne,
  inviteRows,
  MINUTE_MS,
  NOW,
  openWorld,
  RULES,
  seedScene,
  WEEK_MS,
  type Scene,
  type World,
} from './world.js';

let w: World;
let s: Scene;

beforeAll(async () => {
  w = await openWorld();
  s = await seedScene(w.db);
});

afterAll(async () => {
  await w.close();
});

const subject = () => `subject-${crypto.randomUUID()}`;
// The stamp compares the invite's end with the database's clock, so these invites start now.
const inviteNow = () => {
  const now = new Date();
  return inviteOne(w.db, s.admin, { now, expiresAt: new Date(now.getTime() + WEEK_MS) });
};
const signIn = (email: string) => linkFirstSignIn(w.db, { subject: subject(), email });

describe('an invite and the first sign-in', () => {
  it('is marked accepted when the person signs in, and the link tells which one', async () => {
    const invited = await inviteNow();
    const before = Date.now();

    const linked = await signIn(invited.email);

    const [row] = await inviteRows(w.db, invited.personId);
    expect(linked).toEqual({
      linked: true,
      accepted: { inviteId: row.id, personId: invited.personId },
    });
    expect(row.acceptedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(row.cancelledAt).toBeNull();
  });

  it('gives the invited person the name their first sign-in carries', async () => {
    const invited = await inviteNow();

    await linkFirstSignIn(w.db, { subject: subject(), email: invited.email, name: 'Ada Okafor' });

    const [person] = await w.db.select().from(users).where(eq(users.id, invited.personId));
    expect(person).toMatchObject({ displayName: 'Ada Okafor', status: 'active' });
  });

  it('keeps the time of the first sign-in when the person signs in again', async () => {
    const invited = await inviteNow();
    await signIn(invited.email);
    const [first] = await inviteRows(w.db, invited.personId);

    const again = await signIn(invited.email);

    expect(again).toEqual({ linked: false });
    expect((await inviteRows(w.db, invited.personId))[0].acceptedAt).toEqual(first.acceptedAt);
  });

  it('lets someone with no invite sign in, and marks nothing', async () => {
    const invited = await inviteNow();
    await w.db.delete(personInvites).where(eq(personInvites.userId, invited.personId));

    expect(await signIn(invited.email)).toEqual({ linked: true });
  });

  it('does not mark an invite that ran out before the sign-in', async () => {
    const invited = await inviteOne(w.db, s.admin, {
      now: new Date(NOW.getTime() - 2 * WEEK_MS),
      expiresAt: new Date(NOW.getTime() - WEEK_MS),
    });

    expect(await signIn(invited.email)).toEqual({ linked: true });
    expect((await inviteRows(w.db, invited.personId))[0].acceptedAt).toBeNull();
  });

  it('does not mark an invite that was cancelled before the person came back and signed in', async () => {
    const invited = await inviteNow();
    await cancelInvite(w.db, s.admin, RULES.people, invited.personId);
    await reactivatePerson(w.db, s.admin, RULES.people, invited.personId);

    expect(await signIn(invited.email)).toEqual({ linked: true });
    expect(await inviteRows(w.db, invited.personId)).toMatchObject([{ acceptedAt: null }]);
  });

  it('still answers yes or no to the callers that ask only that', async () => {
    const invited = await inviteNow();

    expect(await linkPersonToSubject(w.db, { subject: subject(), email: invited.email })).toBe(
      true,
    );
    expect((await inviteRows(w.db, invited.personId))[0].acceptedAt).toBeInstanceOf(Date);
  });
});

describe('an accepted invite', () => {
  it('is no longer one the person is waiting on, nor one that opens', async () => {
    const invited = await inviteNow();
    await signIn(invited.email);

    expect((await invitesOf(w.db, s.org, [invited.personId])).size).toBe(0);
    expect(await findOpenInvite(w.db, invited.tokenHash, new Date())).toBeUndefined();
  });

  it('does not open again, or stand in the way, when the person is set back to waiting', async () => {
    const invited = await inviteNow();
    await signIn(invited.email);
    await w.db
      .update(users)
      .set({ status: 'invited', externalId: null })
      .where(eq(users.id, invited.personId));
    const now = new Date(Date.now() + MINUTE_MS);
    const link = {
      tokenHash: aHash(),
      now,
      expiresAt: new Date(now.getTime() + WEEK_MS),
      minGapMs: MINUTE_MS,
    };

    expect(await findOpenInvite(w.db, invited.tokenHash, new Date())).toBeUndefined();
    expect((await invitesOf(w.db, s.org, [invited.personId])).size).toBe(0);
    const again = await replaceInviteLink(w.db, s.admin, RULES.people, invited.personId, link);

    expect(again).toMatchObject({ ok: true, invite: { sendCount: 1 } });
    const rows = await inviteRows(w.db, invited.personId);
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.acceptedAt === null)).toMatchObject([
      { tokenHash: link.tokenHash },
    ]);
    expect(await findOpenInvite(w.db, link.tokenHash, now)).toMatchObject({
      personId: invited.personId,
    });
  });
});
