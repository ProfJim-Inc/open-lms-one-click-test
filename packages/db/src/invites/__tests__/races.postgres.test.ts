import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedPerson, sqlStateOf, SQLSTATE } from '../../__tests__/test-db.js';
import { personInvites, users } from '../../schema.js';
import { cancelInvite, replaceInviteLink } from '../change.js';
import { createInvites } from '../create.js';
import {
  aHash,
  anAddress,
  batchOf,
  inviteOne,
  inviteRows,
  later,
  MINUTE_MS,
  NOW,
  openWorld,
  REAL_URL,
  RULES,
  seedScene,
  WEEK_MS,
  type Scene,
  type World,
} from './world.js';

const ROUNDS = 10;

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(REAL_URL).toBeTruthy();
});

// The in-process database has one connection, so nothing there happens at the same moment.
describe.skipIf(!REAL_URL)('invites on real Postgres', { timeout: 120_000 }, () => {
  let w: World;
  let s: Scene;

  beforeAll(async () => {
    w = await openWorld();
    s = await seedScene(w.db);
  });

  afterAll(async () => {
    await w.close();
  });

  const row = (userId: string, extra: Partial<typeof personInvites.$inferInsert> = {}) => ({
    organisationId: s.org,
    userId,
    tokenHash: aHash(),
    expiresAt: later(WEEK_MS),
    ...extra,
  });

  it('makes one person and one invite when two requests invite the same address', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const email = anAddress();
      const outcomes = await Promise.all(
        [s.admin, s.itAdmin].map((by) => createInvites(w.db, by, RULES, batchOf([email]))),
      );

      const told = outcomes.map((outcome) => outcome.ok && outcome.rows[0].outcome).sort();
      expect(told).toEqual(['already_member', 'invited']);
      const people = await w.db.select().from(users).where(eq(users.email, email));
      expect(people).toHaveLength(1);
      expect(await inviteRows(w.db, people[0].id)).toHaveLength(1);
    }
  });

  it('lets one of two resends at once through and holds the other to the minute', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const invited = await inviteOne(w.db, s.admin);
      const link = () => ({
        tokenHash: aHash(),
        now: later(MINUTE_MS),
        expiresAt: later(MINUTE_MS + WEEK_MS),
        minGapMs: MINUTE_MS,
      });

      const outcomes = await Promise.all(
        [s.admin, s.itAdmin].map((by) =>
          replaceInviteLink(w.db, by, RULES.people, invited.personId, link()),
        ),
      );

      expect(outcomes.map((outcome) => (outcome.ok ? 'ok' : outcome.refused)).sort()).toEqual([
        'ok',
        'too_soon',
      ]);
      expect(await inviteRows(w.db, invited.personId)).toMatchObject([{ sendCount: 2 }]);
    }
  });

  it('ends with the person deactivated or the link replaced, never half of each', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const invited = await inviteOne(w.db, s.admin);
      const link = {
        tokenHash: aHash(),
        now: later(MINUTE_MS),
        expiresAt: later(MINUTE_MS + WEEK_MS),
        minGapMs: MINUTE_MS,
      };

      const [cancelled, resent] = await Promise.all([
        cancelInvite(w.db, s.admin, RULES.people, invited.personId),
        replaceInviteLink(w.db, s.itAdmin, RULES.people, invited.personId, link),
      ]);

      expect(cancelled.ok).toBe(true);
      const [invite] = await inviteRows(w.db, invited.personId);
      expect(invite.cancelledAt).toBeInstanceOf(Date);
      // The resend either went first, or found the invite gone.
      expect(resent.ok ? invite.sendCount : resent.refused).toBe(resent.ok ? 2 : 'no_invite');
    }
  });

  it('takes two lists that overlap in opposite order without either failing', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const emails = Array.from({ length: 12 }, () => anAddress());
      const lists = [emails, [...emails].reverse()];

      const outcomes = await Promise.all(
        [s.admin, s.itAdmin].map((by, n) => createInvites(w.db, by, RULES, batchOf(lists[n]))),
      );

      const told = outcomes.flatMap((outcome) => (outcome.ok ? outcome.rows : []));
      expect(outcomes.map((outcome) => outcome.ok || outcome.refused)).toEqual([true, true]);
      for (const email of emails) {
        const mine = told.filter((row) => row.email === email).map((row) => row.outcome);
        expect(mine.sort()).toEqual(['already_member', 'invited']);
      }
    }
  });

  it('refuses two invites at once for one person, whoever comes first', async () => {
    const userId = await seedPerson(w.db, s.org);

    const states = await Promise.all(
      [0, 1].map(() => sqlStateOf(w.db.insert(personInvites).values(row(userId)))),
    );

    expect(states.sort()).toEqual([SQLSTATE.unique, undefined].sort());
    expect(await inviteRows(w.db, userId)).toHaveLength(1);
  });

  it('finds a link by its hash through the index, not by reading every invite', async () => {
    const userId = await seedPerson(w.db, s.org);
    const ended = Array.from({ length: 2000 }, () => row(userId, { cancelledAt: NOW }));
    await w.db.insert(personInvites).values(ended);
    // Once Postgres has counted a small table it reads it whole, and it may count at any moment.
    await w.db.execute(sql`analyze person_invites`);

    const plan = await w.db.execute(
      sql`explain select id from person_invites where token_hash = ${aHash()}`,
    );
    expect(JSON.stringify(plan.rows)).toContain('person_invites_token_hash');
  });
});
