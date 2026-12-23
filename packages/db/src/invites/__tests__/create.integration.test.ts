import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditAbout,
  giveRoleRow,
  personRow,
  policy,
  roleRows,
  seedActor,
  seedSignedIn,
} from '../../__tests__/people.js';
import { seedOrganisation, seedPerson, seedUnit } from '../../__tests__/test-db.js';
import { eq } from 'drizzle-orm';
import { orgUnitMembers } from '../../schema.js';
import { cancelInvite, recordInviteMail } from '../change.js';
import { createInvites } from '../create.js';
import {
  anAddress,
  batchOf,
  inviteOne,
  inviteRows,
  later,
  MINUTE_MS,
  NOW,
  openWorld,
  peopleIn,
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

const actions = async (targetId: string) =>
  (await auditAbout(w.db, targetId)).map((event) => event.action).sort();

describe('createInvites', () => {
  it('adds a new address as an invited person who holds one invite', async () => {
    const batch = batchOf([anAddress()]);

    const outcome = await createInvites(w.db, s.admin, RULES, batch);

    expect(outcome).toMatchObject({ ok: true, rows: [{ outcome: 'invited' }] });
    const [row] = outcome.ok ? outcome.rows : [];
    const person = await personRow(w.db, row.personId ?? '');
    expect(person).toMatchObject({ email: batch.invites[0].email, status: 'invited' });
    expect(await inviteRows(w.db, person.id)).toMatchObject([
      {
        organisationId: s.org,
        tokenHash: batch.invites[0].tokenHash,
        invitedBy: s.admin.id,
        createdAt: NOW,
        lastSentAt: NOW,
        sendCount: 1,
        expiresAt: later(WEEK_MS),
        cancelledAt: null,
        lastMailOutcome: null,
      },
    ]);
  });

  it('saves no name, so the one their first sign-in carries can be taken', async () => {
    const email = anAddress();

    const outcome = await createInvites(w.db, s.admin, RULES, batchOf([email]));

    const personId = outcome.ok ? outcome.rows[0]?.personId : undefined;
    expect((await personRow(w.db, personId ?? '')).displayName).toBeNull();
  });

  it('records the new person as added, and the invite the way a resend is recorded', async () => {
    const outcome = await createInvites(w.db, s.admin, RULES, batchOf([anAddress()]));

    const [row] = outcome.ok ? outcome.rows : [];
    const recorded = await auditAbout(w.db, row.personId ?? '');
    expect(recorded).toHaveLength(2);
    expect(recorded).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'person.created',
          actorId: s.admin.id,
          requestId: s.admin.requestId,
          details: {},
        }),
        expect.objectContaining({
          action: 'person.updated',
          actorId: s.admin.id,
          requestId: s.admin.requestId,
          details: { changed: ['invite'] },
        }),
      ]),
    );
  });

  it('gives the role and the place, each with its own record', async () => {
    const unitId = await seedUnit(w.db, s.org);
    const batch = batchOf([anAddress()], { role: 'manager', unitId });

    const outcome = await createInvites(w.db, s.admin, RULES, batch);

    const [row] = outcome.ok ? outcome.rows : [];
    const id = row.personId ?? '';
    expect(await roleRows(w.db, id)).toEqual([{ role: 'manager', source: 'manual' }]);
    const places = await w.db.select().from(orgUnitMembers).where(eq(orgUnitMembers.userId, id));
    expect(places).toMatchObject([{ orgUnitId: unitId, source: 'manual' }]);
    expect(await actions(id)).toEqual([
      'person.created',
      'person.updated',
      'role.given',
      'unit.member_added',
    ]);
  });

  it.each([
    ['has signed in', {}, {}],
    [
      'is deactivated',
      { status: 'deactivated' as const, deactivatedAt: NOW },
      { deactivated: { signedIn: true, manageable: true } },
    ],
  ])('leaves someone who %s as they are, and says who', async (_what, state, told) => {
    const email = anAddress();
    const existing = await seedSignedIn(w.db, s.org, { email, ...state });
    const unitId = await seedUnit(w.db, s.org);

    const outcome = await createInvites(
      w.db,
      s.admin,
      RULES,
      batchOf([email], { role: 'author', unitId }),
    );

    expect(outcome).toEqual({
      ok: true,
      rows: [{ email, outcome: 'already_member', personId: existing, ...told }],
    });
    expect(await roleRows(w.db, existing)).toEqual([]);
    expect(await inviteRows(w.db, existing)).toEqual([]);
  });

  it('says so of someone whose invite was cancelled: they are deactivated, not waiting', async () => {
    const first = await inviteOne(w.db, s.admin);
    await cancelInvite(w.db, s.admin, RULES.people, first.personId);

    const outcome = await createInvites(w.db, s.admin, RULES, batchOf([first.email]));

    expect(outcome).toEqual({
      ok: true,
      rows: [
        {
          email: first.email,
          outcome: 'already_member',
          personId: first.personId,
          deactivated: { signedIn: false, manageable: true },
        },
      ],
    });
    expect((await personRow(w.db, first.personId)).status).toBe('deactivated');
  });

  it('says when a deactivated person is one the inviter may not change', async () => {
    const email = anAddress();
    const state = { email, status: 'deactivated' as const, deactivatedAt: NOW };
    const above = await seedSignedIn(w.db, s.org, state);
    await giveRoleRow(w.db, s.org, above, 'it_admin');

    const byAdmin = await createInvites(w.db, s.admin, RULES, batchOf([email]));
    const byItAdmin = await createInvites(w.db, s.itAdmin, RULES, batchOf([email]));

    const told = (manageable: boolean) => ({
      ok: true,
      rows: [
        {
          email,
          outcome: 'already_member',
          personId: above,
          deactivated: { signedIn: true, manageable },
        },
      ],
    });
    expect(byAdmin).toEqual(told(false));
    expect(byItAdmin).toEqual(told(true));
  });

  it('invites the new addresses of a list that also holds a known one', async () => {
    const known = anAddress();
    await seedSignedIn(w.db, s.org, { email: known });

    const outcome = await createInvites(w.db, s.admin, RULES, batchOf([anAddress(), known]));

    expect(outcome.ok && outcome.rows.map((row) => row.outcome)).toEqual([
      'invited',
      'already_member',
    ]);
  });

  it('treats the same address in another organisation as new', async () => {
    const email = anAddress();
    await seedPerson(w.db, await seedOrganisation(w.db), { email });

    const outcome = await createInvites(w.db, s.admin, RULES, batchOf([email]));

    expect(outcome).toMatchObject({ ok: true, rows: [{ outcome: 'invited' }] });
  });
});

describe('an address of someone still waiting to sign in', () => {
  it('gives a person added by hand their first invite', async () => {
    const email = anAddress();
    const byHand = await seedPerson(w.db, s.org, { email });
    const batch = batchOf([email]);

    const outcome = await createInvites(w.db, s.admin, RULES, batch);

    expect(outcome).toMatchObject({
      ok: true,
      rows: [{ email, outcome: 'invited', personId: byHand }],
    });
    expect(await inviteRows(w.db, byHand)).toMatchObject([
      { tokenHash: batch.invites[0].tokenHash, sendCount: 1, invitedBy: s.admin.id },
    ]);
    expect(await auditAbout(w.db, byHand)).toMatchObject([
      { action: 'person.updated', actorId: s.admin.id, details: { changed: ['invite'] } },
    ]);
  });

  it('gives them the role and the place that go with the invite', async () => {
    const email = anAddress();
    const byHand = await seedPerson(w.db, s.org, { email });
    const unitId = await seedUnit(w.db, s.org);

    await createInvites(w.db, s.admin, RULES, batchOf([email], { role: 'author', unitId }));

    expect(await roleRows(w.db, byHand)).toEqual([{ role: 'author', source: 'manual' }]);
    expect(await actions(byHand)).toEqual(['person.updated', 'role.given', 'unit.member_added']);
  });

  it('renews the link of someone who holds an invite, once the minute is over', async () => {
    const first = batchOf([anAddress()]);
    await createInvites(w.db, s.admin, RULES, first);
    const again = batchOf([first.invites[0].email], {
      now: later(MINUTE_MS),
      expiresAt: later(MINUTE_MS + WEEK_MS),
    });

    const outcome = await createInvites(w.db, s.admin, RULES, again);

    expect(outcome).toMatchObject({ ok: true, rows: [{ outcome: 'invited' }] });
    const [row] = outcome.ok ? outcome.rows : [];
    expect(await inviteRows(w.db, row.personId ?? '')).toMatchObject([
      { tokenHash: again.invites[0].tokenHash, sendCount: 2, lastSentAt: later(MINUTE_MS) },
    ]);
  });

  it('renews an invite whose role and place the person already has', async () => {
    const email = anAddress();
    const unitId = await seedUnit(w.db, s.org);
    await createInvites(w.db, s.admin, RULES, batchOf([email], { role: 'author', unitId }));
    const again = batchOf([email], { role: 'author', unitId, now: later(MINUTE_MS) });

    const outcome = await createInvites(w.db, s.admin, RULES, again);

    expect(outcome).toMatchObject({ ok: true, rows: [{ outcome: 'invited' }] });
    const [row] = outcome.ok ? outcome.rows : [];
    expect(await roleRows(w.db, row.personId ?? '')).toEqual([
      { role: 'author', source: 'manual' },
    ]);
  });

  it('leaves someone invited less than a minute ago as they are', async () => {
    const first = batchOf([anAddress()]);
    await createInvites(w.db, s.admin, RULES, first);
    const again = batchOf([first.invites[0].email], { now: later(MINUTE_MS - 1) });

    const outcome = await createInvites(w.db, s.admin, RULES, again);

    expect(outcome).toMatchObject({ ok: true, rows: [{ outcome: 'already_member' }] });
    const [row] = outcome.ok ? outcome.rows : [];
    expect(await inviteRows(w.db, row.personId ?? '')).toMatchObject([
      { tokenHash: first.invites[0].tokenHash, sendCount: 1 },
    ]);
  });

  it('invites again at once someone whose mail did not go out', async () => {
    const first = await inviteOne(w.db, s.admin);
    await recordInviteMail(w.db, first, 'failed');
    const again = batchOf([first.email], { now: later(1000) });

    const outcome = await createInvites(w.db, s.admin, RULES, again);

    expect(outcome).toMatchObject({ ok: true, rows: [{ outcome: 'invited' }] });
    expect(await inviteRows(w.db, first.personId)).toMatchObject([
      { tokenHash: again.invites[0].tokenHash, sendCount: 2 },
    ]);
  });

  it('leaves someone who may do more than the inviter as they are', async () => {
    const email = anAddress();
    await createInvites(w.db, s.itAdmin, RULES, batchOf([email], { role: 'it_admin' }));
    const again = batchOf([email], { now: later(MINUTE_MS), role: 'manager' });

    const outcome = await createInvites(w.db, s.admin, RULES, again);

    expect(outcome).toMatchObject({ ok: true, rows: [{ outcome: 'already_member' }] });
    const [row] = outcome.ok ? outcome.rows : [];
    expect(await roleRows(w.db, row.personId ?? '')).toEqual([
      { role: 'it_admin', source: 'manual' },
    ]);
  });
});

describe('the order of a batch', () => {
  it('answers in the order the addresses were given, whatever order they are written in', async () => {
    const [last, first, middle] = ['zed', 'abe', 'kim'].map((name) => `${name}.${anAddress()}`);

    const outcome = await createInvites(w.db, s.admin, RULES, batchOf([last, first, middle]));

    expect(outcome.ok && outcome.rows.map((row) => row.email)).toEqual([last, first, middle]);
  });
});

describe('a batch that is refused', () => {
  const nothingWritten = async (run: () => Promise<unknown>, refused: string) => {
    const before = await peopleIn(w.db, s.org);
    expect(await run()).toEqual({ ok: false, refused });
    expect(await peopleIn(w.db, s.org)).toBe(before);
  };

  it('writes nothing when the role allows more than the inviter may do', async () => {
    const batch = batchOf([anAddress(), anAddress()], { role: 'it_admin' });
    await nothingWritten(() => createInvites(w.db, s.admin, RULES, batch), 'role_above_actor');
  });

  it('writes nothing when the inviter may not give roles at all', async () => {
    const rules = { ...RULES, roles: { ...policy('roles'), mayAct: () => false } };
    const batch = batchOf([anAddress()], { role: 'manager' });
    await nothingWritten(() => createInvites(w.db, s.admin, rules, batch), 'not_allowed');
  });

  it('writes nothing when there is no such unit', async () => {
    const batch = batchOf([anAddress()], { unitId: crypto.randomUUID() });
    await nothingWritten(() => createInvites(w.db, s.admin, RULES, batch), 'unit_not_found');
  });

  it('does not place people in another organisation’s unit', async () => {
    const unitId = await seedUnit(w.db, await seedOrganisation(w.db));
    const batch = batchOf([anAddress()], { unitId });
    await nothingWritten(() => createInvites(w.db, s.admin, RULES, batch), 'unit_not_found');
  });

  it('refuses someone who may not manage people', async () => {
    const author = await seedActor(w.db, s.org, 'author');
    await nothingWritten(
      () => createInvites(w.db, author, RULES, batchOf([anAddress()])),
      'not_allowed',
    );
  });

  it('undoes the people before it when a later one cannot be written', async () => {
    const batch = batchOf([anAddress(), anAddress()]);
    batch.invites[1].tokenHash = batch.invites[0].tokenHash;
    const before = await peopleIn(w.db, s.org);

    await expect(createInvites(w.db, s.admin, RULES, batch)).rejects.toThrow();

    expect(await peopleIn(w.db, s.org)).toBe(before);
  });
});
