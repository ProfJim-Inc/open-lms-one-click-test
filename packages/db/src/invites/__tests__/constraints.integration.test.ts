import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { constraintOf, seedPerson } from '../../__tests__/test-db.js';
import { personInvites, users } from '../../schema.js';
import {
  aHash,
  inviteOne,
  inviteRows,
  later,
  NOW,
  openWorld,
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

const row = (userId: string, extra: Partial<typeof personInvites.$inferInsert> = {}) => ({
  organisationId: s.org,
  userId,
  tokenHash: aHash(),
  expiresAt: later(WEEK_MS),
  ...extra,
});

describe('what the table holds to on its own', () => {
  it('refuses a second invite for a person while the first is not cancelled', async () => {
    const userId = await seedPerson(w.db, s.org);
    await w.db.insert(personInvites).values(row(userId));

    const second = w.db.insert(personInvites).values(row(userId));

    expect(await constraintOf(second)).toBe('person_invites_one_live_per_person');
  });

  it('takes a new invite once the one before it is cancelled', async () => {
    const userId = await seedPerson(w.db, s.org);
    await w.db.insert(personInvites).values(row(userId, { cancelledAt: NOW }));

    await w.db.insert(personInvites).values(row(userId));

    expect(await inviteRows(w.db, userId)).toHaveLength(2);
  });

  it('never keeps the same link hash twice', async () => {
    const tokenHash = aHash();
    await w.db.insert(personInvites).values(row(await seedPerson(w.db, s.org), { tokenHash }));

    const again = w.db
      .insert(personInvites)
      .values(row(await seedPerson(w.db, s.org), { tokenHash }));

    expect(await constraintOf(again)).toBe('person_invites_token_hash');
  });

  it.each([
    ['a token as it is in the link', 'q83vEjRWeJCrze8BI0VniQ_-aGVsbG8td29ybGQtMTIzNDU2Nzg'],
    ['a hash in upper case', 'A'.repeat(64)],
    ['a hash cut short', 'a'.repeat(63)],
  ])('stores only the hash of a link, not %s', async (_what, tokenHash) => {
    const write = w.db
      .insert(personInvites)
      .values(row(await seedPerson(w.db, s.org), { tokenHash }));
    expect(await constraintOf(write)).toBe('person_invites_token_is_a_hash');
  });

  it('refuses a send count below one', async () => {
    const write = w.db
      .insert(personInvites)
      .values(row(await seedPerson(w.db, s.org), { sendCount: 0 }));
    expect(await constraintOf(write)).toBe('person_invites_send_count_positive');
  });

  it('removes a person’s invites with the person', async () => {
    const invited = await inviteOne(w.db, s.admin);

    await w.db.delete(users).where(eq(users.id, invited.personId));

    expect(await inviteRows(w.db, invited.personId)).toEqual([]);
  });

  it('keeps an invite when the person who sent it is removed', async () => {
    const other = await seedScene(w.db);
    const invited = await inviteOne(w.db, other.admin);

    await w.db.delete(users).where(eq(users.id, other.admin.id));

    expect(await inviteRows(w.db, invited.personId)).toMatchObject([{ invitedBy: null }]);
  });

  it('does not let an invite point at a person of another organisation', async () => {
    const other = await seedScene(w.db);
    const write = w.db.insert(personInvites).values(row(await seedPerson(w.db, other.org)));
    expect(await constraintOf(write)).toBe('person_invites_user_organisation_fk');
  });
});
