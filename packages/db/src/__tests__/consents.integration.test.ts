import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, reasonOf, seedOrganisation, seedPerson, type OpenTestDb } from './test-db.js';
import { makeCurrentAnswer, recordConsent, type ConsentAnswer } from '../consents.js';
import * as schema from '../schema.js';

const NOTICE = 'context-notice-2026-12';

let t: OpenTestDb;
let orgA: string;
let orgB: string;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const answer = (userId: string, overrides: Partial<ConsentAnswer> = {}): ConsentAnswer => ({
  organisationId: orgA,
  userId,
  source: 'crm',
  granted: true,
  noticeVersion: NOTICE,
  ...overrides,
});

const eventsOf = (userId: string) =>
  t.db
    .select()
    .from(schema.consentEvents)
    .where(eq(schema.consentEvents.userId, userId))
    .orderBy(asc(schema.consentEvents.recordedAt));

const currentOf = (userId: string) =>
  t.db.select().from(schema.consents).where(eq(schema.consents.userId, userId));

describe('recordConsent', () => {
  it('writes the event and the current answer, and returns the event', async () => {
    const userId = await seedPerson(t.db, orgA);

    const event = await recordConsent(t.db, answer(userId));

    expect(event).toMatchObject({
      organisationId: orgA,
      userId,
      source: 'crm',
      granted: true,
      actorId: null,
      noticeVersion: NOTICE,
    });
    expect(await eventsOf(userId)).toEqual([event]);
    expect(await currentOf(userId)).toEqual([
      { organisationId: orgA, userId, source: 'crm', granted: true, updatedAt: event.recordedAt },
    ]);
  });

  it('appends a second answer and moves the current answer to it', async () => {
    const userId = await seedPerson(t.db, orgA);
    const admin = await seedPerson(t.db, orgA);

    await recordConsent(t.db, answer(userId));
    const withdrawn = await recordConsent(
      t.db,
      answer(userId, { granted: false, actorId: admin, noticeVersion: 'v2' }),
    );

    const events = await eventsOf(userId);
    expect(events.map((e) => [e.granted, e.actorId, e.noticeVersion])).toEqual([
      [true, null, NOTICE],
      [false, admin, 'v2'],
    ]);
    expect(await currentOf(userId)).toMatchObject([
      { granted: false, updatedAt: withdrawn.recordedAt },
    ]);
  });

  it('keeps each source separate', async () => {
    const userId = await seedPerson(t.db, orgA);
    await recordConsent(t.db, answer(userId, { source: 'crm', granted: true }));
    await recordConsent(t.db, answer(userId, { source: 'docs', granted: false }));
    const current = await currentOf(userId);
    expect(current.map((c) => [c.source, c.granted]).sort()).toEqual([
      ['crm', true],
      ['docs', false],
    ]);
  });

  it('refuses a learner from another organisation and writes nothing', async () => {
    const userId = await seedPerson(t.db, orgB);
    await expect(recordConsent(t.db, answer(userId))).rejects.toThrow(/not in organisation/);
    expect([await eventsOf(userId), await currentOf(userId)]).toEqual([[], []]);
  });

  it('refuses a learner who does not exist', async () => {
    const userId = crypto.randomUUID();
    await expect(recordConsent(t.db, answer(userId))).rejects.toThrow(/not in organisation/);
    expect(await eventsOf(userId)).toEqual([]);
  });
});

describe('the current answer', () => {
  // Postgres keeps microseconds; two answers inside one millisecond must still keep their order.
  const eventAt = async (userId: string, granted: boolean, recordedAt: string) => {
    const [event] = await t.db
      .insert(schema.consentEvents)
      .values({
        organisationId: orgA,
        userId,
        source: 'crm',
        granted,
        noticeVersion: NOTICE,
        recordedAt: sql`${recordedAt}::timestamptz`,
      })
      .returning({ id: schema.consentEvents.id });
    return event.id;
  };

  it('is not replaced by an older answer from the same millisecond', async () => {
    const userId = await seedPerson(t.db, orgA);
    const withdrawal = await eventAt(userId, false, '2026-12-21 10:00:00.123900+00');
    const olderGrant = await eventAt(userId, true, '2026-12-21 10:00:00.123100+00');

    await makeCurrentAnswer(t.db, withdrawal);
    await makeCurrentAnswer(t.db, olderGrant);

    expect(await currentOf(userId)).toMatchObject([{ granted: false }]);
  });
});

describe('the consent history', () => {
  it('cannot be changed once written', async () => {
    const userId = await seedPerson(t.db, orgA);
    const event = await recordConsent(t.db, answer(userId));
    const reason = await reasonOf(
      t.db
        .update(schema.consentEvents)
        .set({ granted: false })
        .where(eq(schema.consentEvents.id, event.id)),
    );
    expect(reason).toMatch(/append-only/);
    expect(await eventsOf(userId)).toEqual([event]);
  });

  it('outlives the learner, while the current answer goes with them', async () => {
    const userId = await seedPerson(t.db, orgA);
    const event = await recordConsent(t.db, answer(userId));

    await t.db.delete(schema.users).where(eq(schema.users.id, userId));

    expect(await eventsOf(userId)).toEqual([event]);
    expect(await currentOf(userId)).toEqual([]);
  });

  it('goes with the organisation, together with the current answers', async () => {
    const org = await seedOrganisation(t.db);
    const userId = await seedPerson(t.db, org);
    await recordConsent(t.db, answer(userId, { organisationId: org }));

    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, org));

    expect([await eventsOf(userId), await currentOf(userId)]).toEqual([[], []]);
  });

  it('rejects an unknown source', async () => {
    const userId = await seedPerson(t.db, orgA);
    const source = 'payroll' as ConsentAnswer['source'];
    const reason = await reasonOf(
      t.db
        .insert(schema.consentEvents)
        .values({ organisationId: orgA, userId, source, granted: true, noticeVersion: NOTICE }),
    );
    expect(reason).toMatch(/consent_events_source_known/);
  });
});
