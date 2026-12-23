import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { giveRoleRow } from '../../__tests__/people.js';
import { seedOrganisation, seedPerson, seedUnit } from '../../__tests__/test-db.js';
import { organisations, personInvites, users } from '../../schema.js';
import { cancelInvite, recordInviteMail } from '../change.js';
import { findAcceptedInvite, findOpenInvite, invitesOf, organisationNameOf } from '../read.js';
import {
  aHash,
  inviteOne,
  later,
  NOW,
  openWorld,
  RULES,
  seedActor,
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
  await w.db
    .update(organisations)
    .set({ name: 'Harbour School' })
    .where(eq(organisations.id, s.org));
});

afterAll(async () => {
  await w.close();
});

describe('findOpenInvite', () => {
  it('says who was invited into which organisation', async () => {
    const invited = await inviteOne(w.db, s.admin);

    expect(await findOpenInvite(w.db, invited.tokenHash, NOW)).toEqual({
      inviteId: invited.inviteId,
      personId: invited.personId,
      organisationId: s.org,
      organisationName: 'Harbour School',
      email: invited.email,
      roles: [],
    });
  });

  it('lists the roles the person holds, across the organisation and over a unit', async () => {
    const invited = await inviteOne(w.db, s.admin, { role: 'author' });
    const orgUnitId = await seedUnit(w.db, s.org);
    await giveRoleRow(w.db, s.org, invited.personId, 'manager', { orgUnitId });

    const found = await findOpenInvite(w.db, invited.tokenHash, NOW);

    expect(found?.roles).toHaveLength(2);
    expect(found?.roles).toEqual(
      expect.arrayContaining([
        { role: 'author', orgUnitId: null },
        { role: 'manager', orgUnitId },
      ]),
    );
  });

  it('works until the moment it runs out, and not at it', async () => {
    const invited = await inviteOne(w.db, s.admin);

    expect(await findOpenInvite(w.db, invited.tokenHash, later(WEEK_MS - 1))).toBeDefined();
    expect(await findOpenInvite(w.db, invited.tokenHash, later(WEEK_MS))).toBeUndefined();
  });

  it.each([
    ['is not the hash of any link', async () => aHash()],
    [
      'belongs to a cancelled invite',
      async () => {
        const invited = await inviteOne(w.db, s.admin);
        await cancelInvite(w.db, s.admin, RULES.people, invited.personId);
        return invited.tokenHash;
      },
    ],
    [
      'belongs to someone who has signed in',
      async () => {
        const invited = await inviteOne(w.db, s.admin);
        await w.db
          .update(users)
          .set({ status: 'active', externalId: crypto.randomUUID() })
          .where(eq(users.id, invited.personId));
        return invited.tokenHash;
      },
    ],
    [
      'belongs to someone deactivated by hand',
      async () => {
        const invited = await inviteOne(w.db, s.admin);
        await w.db
          .update(users)
          .set({ status: 'deactivated', deactivatedAt: NOW })
          .where(eq(users.id, invited.personId));
        return invited.tokenHash;
      },
    ],
  ])('finds nothing for a hash that %s', async (_what, hash) => {
    expect(await findOpenInvite(w.db, await hash(), NOW)).toBeUndefined();
  });
});

describe('findAcceptedInvite', () => {
  const accept = (userId: string) =>
    w.db.update(personInvites).set({ acceptedAt: NOW }).where(eq(personInvites.userId, userId));

  it('names the accepted invite a hash belongs to, by ids alone', async () => {
    const invited = await inviteOne(w.db, s.admin);
    await accept(invited.personId);

    expect(await findAcceptedInvite(w.db, invited.tokenHash)).toEqual({
      inviteId: invited.inviteId,
      personId: invited.personId,
    });
  });

  it.each([
    ['is not the hash of any link', async () => aHash()],
    ['belongs to an invite still waiting', async () => (await inviteOne(w.db, s.admin)).tokenHash],
    [
      'belongs to a cancelled invite',
      async () => {
        const invited = await inviteOne(w.db, s.admin);
        await cancelInvite(w.db, s.admin, RULES.people, invited.personId);
        return invited.tokenHash;
      },
    ],
    [
      'is all but the last character of an accepted one',
      async () => {
        const invited = await inviteOne(w.db, s.admin);
        await accept(invited.personId);
        return `${invited.tokenHash.slice(0, -1)}${invited.tokenHash.endsWith('0') ? '1' : '0'}`;
      },
    ],
  ])('finds nothing for a hash that %s', async (_what, hash) => {
    expect(await findAcceptedInvite(w.db, await hash())).toBeUndefined();
  });
});

describe('invitesOf', () => {
  it('reads the invite of each person asked about, and of nobody else', async () => {
    const first = await inviteOne(w.db, s.admin);
    const second = await inviteOne(w.db, s.admin);
    await inviteOne(w.db, s.admin);
    const byHand = await seedPerson(w.db, s.org);
    await recordInviteMail(w.db, first, 'sent');

    const held = await invitesOf(w.db, s.org, [first.personId, second.personId, byHand]);

    expect([...held.keys()].sort()).toEqual([first.personId, second.personId].sort());
    expect(held.get(first.personId)).toEqual({
      sentAt: NOW,
      expiresAt: later(WEEK_MS),
      sendCount: 1,
      mail: 'sent',
    });
    expect(held.get(second.personId)?.mail).toBeNull();
  });

  it('leaves out a cancelled invite', async () => {
    const invited = await inviteOne(w.db, s.admin);
    await cancelInvite(w.db, s.admin, RULES.people, invited.personId);

    expect((await invitesOf(w.db, s.org, [invited.personId])).size).toBe(0);
  });

  it.each([
    ['has signed in', { status: 'active' as const, externalId: 'a-sign-in' }],
    ['was deactivated', { status: 'deactivated' as const, deactivatedAt: NOW }],
  ])('leaves out the invite of someone who %s', async (_what, state) => {
    const invited = await inviteOne(w.db, s.admin);
    const externalId = 'externalId' in state ? crypto.randomUUID() : null;
    await w.db
      .update(users)
      .set({ ...state, externalId })
      .where(eq(users.id, invited.personId));

    expect((await invitesOf(w.db, s.org, [invited.personId])).size).toBe(0);
  });

  it('does not read across organisations', async () => {
    const other = await seedOrganisation(w.db);
    const invited = await inviteOne(w.db, await seedActor(w.db, other, 'admin'));

    expect((await invitesOf(w.db, s.org, [invited.personId])).size).toBe(0);
  });

  it('answers for nobody without asking the database', async () => {
    expect((await invitesOf(undefined as never, s.org, [])).size).toBe(0);
  });
});

describe('organisationNameOf', () => {
  it('reads the name, and nothing for an id that is no organisation’s', async () => {
    expect(await organisationNameOf(w.db, s.org)).toBe('Harbour School');
    expect(await organisationNameOf(w.db, crypto.randomUUID())).toBeUndefined();
  });
});
