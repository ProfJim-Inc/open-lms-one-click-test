import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditAbout, personRow, seedSignedIn } from '../../__tests__/people.js';
import { updatePerson } from '../../people/edit.js';
import { deactivatePerson, reactivatePerson } from '../../people/status.js';
import { seedPerson } from '../../__tests__/test-db.js';
import { personInvites, users } from '../../schema.js';
import { cancelInvite, recordInviteMail, replaceInviteLink } from '../change.js';
import { findOpenInvite, invitesOf } from '../read.js';
import {
  aHash,
  anAddress,
  inviteOne,
  inviteRows,
  later,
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
const people = RULES.people;

beforeAll(async () => {
  w = await openWorld();
  s = await seedScene(w.db);
});

afterAll(async () => {
  await w.close();
});

const linkAt = (now: Date) => ({
  tokenHash: aHash(),
  now,
  expiresAt: new Date(now.getTime() + WEEK_MS),
  minGapMs: MINUTE_MS,
});
const signIn = (id: string) =>
  w.db
    .update(users)
    .set({ status: 'active', externalId: crypto.randomUUID() })
    .where(eq(users.id, id));

describe('replaceInviteLink', () => {
  it('gives the invite a new link and counts it', async () => {
    const invited = await inviteOne(w.db, s.admin);
    const link = linkAt(later(MINUTE_MS));

    const outcome = await replaceInviteLink(w.db, s.admin, people, invited.personId, link);

    expect(outcome).toEqual({
      ok: true,
      invite: {
        inviteId: invited.inviteId,
        email: invited.email,
        sentAt: link.now,
        sendCount: 2,
      },
    });
    expect(await inviteRows(w.db, invited.personId)).toMatchObject([
      { tokenHash: link.tokenHash, lastSentAt: link.now, expiresAt: link.expiresAt, sendCount: 2 },
    ]);
  });

  it('stops the link before it from working', async () => {
    const invited = await inviteOne(w.db, s.admin);
    const link = linkAt(later(MINUTE_MS));

    await replaceInviteLink(w.db, s.admin, people, invited.personId, link);

    expect(await findOpenInvite(w.db, invited.tokenHash, link.now)).toBeUndefined();
    expect(await findOpenInvite(w.db, link.tokenHash, link.now)).toMatchObject({
      personId: invited.personId,
    });
  });

  it('forgets how the mail for the link before it went', async () => {
    const invited = await inviteOne(w.db, s.admin);
    await recordInviteMail(w.db, invited, 'failed');

    await replaceInviteLink(w.db, s.admin, people, invited.personId, linkAt(later(MINUTE_MS)));

    expect(await inviteRows(w.db, invited.personId)).toMatchObject([{ lastMailOutcome: null }]);
  });

  it('refuses a second link within the minute and says when one is allowed', async () => {
    const invited = await inviteOne(w.db, s.admin);
    const tooSoon = linkAt(later(MINUTE_MS - 1));

    const outcome = await replaceInviteLink(w.db, s.admin, people, invited.personId, tooSoon);

    expect(outcome).toEqual({ ok: false, refused: 'too_soon', nextAt: later(MINUTE_MS) });
    expect(await inviteRows(w.db, invited.personId)).toMatchObject([
      { tokenHash: invited.tokenHash, sendCount: 1 },
    ]);
  });

  it.each([
    ['failed', 'failed'],
    ['was a link to copy, with mail off', 'not_configured'],
  ] as const)(
    'makes a link at once after a mail that %s: nobody waits when nothing was mailed',
    async (_what, mail) => {
      const invited = await inviteOne(w.db, s.admin);
      await recordInviteMail(w.db, invited, mail);
      const atOnce = linkAt(later(1000));

      const outcome = await replaceInviteLink(w.db, s.admin, people, invited.personId, atOnce);

      expect(outcome).toMatchObject({ ok: true, invite: { sendCount: 2, sentAt: later(1000) } });
      expect(await inviteRows(w.db, invited.personId)).toMatchObject([
        { tokenHash: atOnce.tokenHash, sendCount: 2, lastMailOutcome: null },
      ]);
    },
  );

  it.each([
    ['went out', 'sent'],
    ['has not been answered for yet', null],
  ] as const)('still keeps the minute after a mail that %s', async (_what, mail) => {
    const invited = await inviteOne(w.db, s.admin);
    if (mail) {
      await recordInviteMail(w.db, invited, mail);
    }

    const outcome = await replaceInviteLink(
      w.db,
      s.admin,
      people,
      invited.personId,
      linkAt(later(1000)),
    );

    expect(outcome).toEqual({ ok: false, refused: 'too_soon', nextAt: later(MINUTE_MS) });
  });

  it('gives an invite that ran out a link that works again', async () => {
    const invited = await inviteOne(w.db, s.admin);
    const link = linkAt(later(2 * WEEK_MS));

    const outcome = await replaceInviteLink(w.db, s.admin, people, invited.personId, link);

    expect(outcome.ok).toBe(true);
    expect(await findOpenInvite(w.db, link.tokenHash, link.now)).toBeDefined();
  });

  it('records who sent the invite again, and nothing of the link', async () => {
    const invited = await inviteOne(w.db, s.admin);

    await replaceInviteLink(w.db, s.itAdmin, people, invited.personId, linkAt(later(MINUTE_MS)));

    const resent = (await auditAbout(w.db, invited.personId)).filter(
      (event) => event.actorId === s.itAdmin.id,
    );
    expect(resent).toMatchObject([
      {
        action: 'person.updated',
        details: { changed: ['invite'] },
        requestId: s.itAdmin.requestId,
      },
    ]);
  });

  it('gives a person added by hand their first invite', async () => {
    const id = await seedPerson(w.db, s.org);
    const link = linkAt(NOW);

    const outcome = await replaceInviteLink(w.db, s.admin, people, id, link);

    expect(outcome).toMatchObject({ ok: true, invite: { sentAt: NOW, sendCount: 1 } });
    expect(await inviteRows(w.db, id)).toMatchObject([
      { tokenHash: link.tokenHash, invitedBy: s.admin.id, expiresAt: link.expiresAt },
    ]);
    expect(await findOpenInvite(w.db, link.tokenHash, NOW)).toMatchObject({ personId: id });
  });

  it('invites again someone whose invite was cancelled and who was reactivated', async () => {
    const invited = await inviteOne(w.db, s.admin);
    await cancelInvite(w.db, s.admin, people, invited.personId);
    await reactivatePerson(w.db, s.admin, people, invited.personId);
    const link = linkAt(NOW);

    const outcome = await replaceInviteLink(w.db, s.admin, people, invited.personId, link);

    expect(outcome).toMatchObject({ ok: true, invite: { sendCount: 1 } });
    expect(await inviteRows(w.db, invited.personId)).toHaveLength(2);
    expect(await findOpenInvite(w.db, link.tokenHash, NOW)).toBeDefined();
    expect(await findOpenInvite(w.db, invited.tokenHash, NOW)).toBeUndefined();
  });

  it.each([
    [
      'has signed in',
      async () => {
        const { personId } = await inviteOne(w.db, s.admin);
        await signIn(personId);
        return personId;
      },
    ],
    [
      'had the invite cancelled',
      async () => {
        const { personId } = await inviteOne(w.db, s.admin);
        await cancelInvite(w.db, s.admin, people, personId);
        return personId;
      },
    ],
  ])('has no invite to send again for someone who %s', async (_what, person) => {
    const id = await person();
    const outcome = await replaceInviteLink(w.db, s.admin, people, id, linkAt(later(WEEK_MS)));
    expect(outcome).toEqual({ ok: false, refused: 'no_invite' });
  });

  it('knows no person by an id that is nobody’s', async () => {
    const outcome = await replaceInviteLink(
      w.db,
      s.admin,
      people,
      crypto.randomUUID(),
      linkAt(NOW),
    );
    expect(outcome).toEqual({ ok: false, refused: 'not_found' });
  });

  it('keeps an admin away from the invite of someone who may do more', async () => {
    const invited = await inviteOne(w.db, s.itAdmin, { role: 'it_admin' });
    const link = linkAt(later(MINUTE_MS));

    const outcome = await replaceInviteLink(w.db, s.admin, people, invited.personId, link);

    expect(outcome).toEqual({ ok: false, refused: 'above_actor' });
  });
});

describe('cancelInvite', () => {
  it('ends the invite and deactivates the person together', async () => {
    const invited = await inviteOne(w.db, s.admin);

    const outcome = await cancelInvite(w.db, s.admin, people, invited.personId);

    expect(outcome).toMatchObject({ ok: true, person: { status: 'deactivated' } });
    const [invite] = await inviteRows(w.db, invited.personId);
    expect(invite.cancelledAt).toBeInstanceOf(Date);
    expect((await personRow(w.db, invited.personId)).status).toBe('deactivated');
  });

  it('stops the link from working', async () => {
    const invited = await inviteOne(w.db, s.admin);

    await cancelInvite(w.db, s.admin, people, invited.personId);

    expect(await findOpenInvite(w.db, invited.tokenHash, NOW)).toBeUndefined();
  });

  it('records the deactivation the way deactivating by hand does', async () => {
    const invited = await inviteOne(w.db, s.admin);

    await cancelInvite(w.db, s.admin, people, invited.personId);

    const recorded = (await auditAbout(w.db, invited.personId)).map((event) => event.action);
    expect(recorded).toContain('person.deactivated');
  });

  it('leaves someone who holds no invite as they are', async () => {
    const id = await seedPerson(w.db, s.org);

    const outcome = await cancelInvite(w.db, s.admin, people, id);

    expect(outcome).toEqual({ ok: false, refused: 'no_invite' });
    expect((await personRow(w.db, id)).status).toBe('invited');
  });

  it('does not deactivate someone who has signed in since', async () => {
    const { personId } = await inviteOne(w.db, s.admin);
    await signIn(personId);

    const outcome = await cancelInvite(w.db, s.admin, people, personId);

    expect(outcome).toEqual({ ok: false, refused: 'no_invite' });
    expect((await personRow(w.db, personId)).status).toBe('active');
  });

  it('keeps an admin away from the invite of someone who may do more', async () => {
    const invited = await inviteOne(w.db, s.itAdmin, { role: 'it_admin' });

    const outcome = await cancelInvite(w.db, s.admin, people, invited.personId);

    expect(outcome).toEqual({ ok: false, refused: 'above_actor' });
    expect(await inviteRows(w.db, invited.personId)).toMatchObject([{ cancelledAt: null }]);
  });

  it('knows no person by an id that is nobody’s', async () => {
    const id = await seedSignedIn(w.db, s.org);
    await w.db.delete(users).where(eq(users.id, id));
    expect(await cancelInvite(w.db, s.admin, people, id)).toEqual({
      ok: false,
      refused: 'not_found',
    });
  });
});

describe('an invite and what else happens to the person', () => {
  it('ends when the person is deactivated by hand, and does not come back with them', async () => {
    const invited = await inviteOne(w.db, s.admin);

    await deactivatePerson(w.db, s.admin, people, invited.personId);
    await reactivatePerson(w.db, s.admin, people, invited.personId);

    expect((await personRow(w.db, invited.personId)).status).toBe('invited');
    expect(await findOpenInvite(w.db, invited.tokenHash, NOW)).toBeUndefined();
    expect((await invitesOf(w.db, s.org, [invited.personId])).size).toBe(0);
  });

  it('stops working when the address it was sent to is changed', async () => {
    const invited = await inviteOne(w.db, s.admin);

    await updatePerson(w.db, s.admin, people, invited.personId, { email: anAddress() });

    expect(await findOpenInvite(w.db, invited.tokenHash, NOW)).toBeUndefined();
    const held = await invitesOf(w.db, s.org, [invited.personId]);
    expect(held.get(invited.personId)?.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
    const [invite] = await inviteRows(w.db, invited.personId);
    expect(invite.tokenHash).not.toBe(invited.tokenHash);
  });

  it('can be sent again to the new address at once, without the minute’s wait', async () => {
    const sent = new Date();
    const invited = await inviteOne(w.db, s.admin, {
      now: sent,
      expiresAt: new Date(sent.getTime() + WEEK_MS),
    });
    const email = anAddress();
    await updatePerson(w.db, s.admin, people, invited.personId, { email });
    const link = linkAt(new Date(Date.now() + 1000));

    const outcome = await replaceInviteLink(w.db, s.admin, people, invited.personId, link);

    expect(outcome).toMatchObject({ ok: true, invite: { email, sendCount: 2 } });
    expect(await findOpenInvite(w.db, link.tokenHash, link.now)).toMatchObject({ email });
  });

  it('keeps working when only the name is changed', async () => {
    const invited = await inviteOne(w.db, s.admin);

    await updatePerson(w.db, s.admin, people, invited.personId, { displayName: 'Ada Lovelace' });

    expect(await findOpenInvite(w.db, invited.tokenHash, NOW)).toBeDefined();
  });
});

describe('recordInviteMail', () => {
  it.each(['sent', 'failed', 'not_configured'] as const)('notes %s', async (outcome) => {
    const invited = await inviteOne(w.db, s.admin);

    await recordInviteMail(w.db, invited, outcome);

    expect(await inviteRows(w.db, invited.personId)).toMatchObject([{ lastMailOutcome: outcome }]);
  });

  it('does not put the outcome of a replaced link on the new one', async () => {
    const invited = await inviteOne(w.db, s.admin);
    await replaceInviteLink(w.db, s.admin, people, invited.personId, linkAt(later(MINUTE_MS)));

    await recordInviteMail(w.db, invited, 'sent');

    expect(await inviteRows(w.db, invited.personId)).toMatchObject([{ lastMailOutcome: null }]);
  });

  it('refuses an outcome it does not know', async () => {
    const invited = await inviteOne(w.db, s.admin);
    const write = w.db
      .update(personInvites)
      .set({ lastMailOutcome: 'queued' as never })
      .where(eq(personInvites.id, invited.inviteId));
    await expect(write).rejects.toThrow();
  });
});
