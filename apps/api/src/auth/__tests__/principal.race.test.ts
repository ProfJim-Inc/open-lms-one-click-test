import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as DbModule from '@open-lms/db';
import { type Database, type FirstSignIn } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { loadPrincipal } from '../principal.js';

type Link = (db: Database, first: FirstSignIn) => Promise<unknown>;
const link = vi.hoisted(() => ({
  instead: undefined as ((real: Link, db: Database) => Promise<unknown>) | undefined,
}));

vi.mock('@open-lms/db', async (original) => {
  const db = await original<typeof DbModule>();
  return {
    ...db,
    linkPersonToSubject: (database: Database, first: FirstSignIn) =>
      link.instead
        ? link.instead(db.linkPersonToSubject, database)
        : db.linkPersonToSubject(database, first),
  };
});

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  link.instead = undefined;
  await t.close();
});

const refused = Object.assign(new Error('Failed query'), {
  cause: Object.assign(new Error('duplicate key'), { code: '23505' }),
});

describe('when another request links the same sign-in while this one is linking', () => {
  it('lets this one in as the person that request linked', async () => {
    const winner = await seedPerson(t.db, org, { email: 'new@example.test' });
    await seedPerson(t.db, org, { email: 'old@example.test' });
    link.instead = async (real, database) => {
      await real(database, { subject: 'raced', email: 'new@example.test' });
      throw refused;
    };

    const person = await loadPrincipal(t.db, {
      subject: 'raced',
      email: 'old@example.test',
      emailVerified: true,
    });

    expect(person.id).toBe(winner);
  });

  it('still fails when linking failed and nobody holds the sign-in', async () => {
    await seedPerson(t.db, org, { email: 'alone@example.test' });
    link.instead = () => Promise.reject(refused);

    const failure = await loadPrincipal(t.db, {
      subject: 'nobody-linked',
      email: 'alone@example.test',
      emailVerified: true,
    }).catch((err: unknown) => err);

    expect(failure).toBe(refused);
  });
});
