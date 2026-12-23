import { expect, it } from 'vitest';
import { auditEvents, organisations, roleAssignments, users } from '../schema.js';
import { completeSetup, getSetup } from '../setup.js';
import { policy } from './people.js';
import { openRealPostgres } from './real-postgres.js';

const url = process.env.TEST_POSTGRES_URL;
const choices = { signIn: 'password', people: 'csv', content: 'empty' } as const;

// The in-memory database runs one transaction at a time, so only a real one can show this.
it.skipIf(!url)(
  'keeps one of two admins who save at the same moment, the first time too',
  async () => {
    const { db, close } = await openRealPostgres(url ?? '', 'setup');
    try {
      const [{ id: organisationId }] = await db
        .insert(organisations)
        .values({ name: 'My organisation' })
        .returning();
      const people = await db
        .insert(users)
        .values(
          ['a', 'b'].map((name) => ({
            organisationId,
            email: `${name}@example.org`,
            displayName: name,
            status: 'active' as const,
          })),
        )
        .returning();
      await db
        .insert(roleAssignments)
        .values(
          people.map(({ id }) => ({ organisationId, userId: id, role: 'it_admin' as const })),
        );
      for (const version of [0, 1]) {
        const saved = await Promise.all(
          people.map(({ id, displayName }) =>
            completeSetup(
              db,
              { id, organisationId, requestId: crypto.randomUUID() },
              policy('roles'),
              { name: `${displayName} ${version}`, choices, version },
            ),
          ),
        );
        const [winner] = saved.filter((result) => typeof result === 'object');
        expect(saved.filter((result) => result === 'conflict')).toHaveLength(1);
        expect(await getSetup(db, organisationId)).toEqual(winner);
        expect(await db.select().from(auditEvents)).toHaveLength(version + 1);
      }
    } finally {
      await close();
    }
  },
  60000,
);
