import type { Pool } from 'pg';
import { expect, it, vi } from 'vitest';
import { getMcpSettings, updateMcpSettings } from '../mcp-settings.js';
import { organisations, users, roleAssignments, auditEvents } from '../schema.js';
import { policy } from './people.js';
import { openRealPostgres } from './real-postgres.js';

const url = process.env.TEST_POSTGRES_URL;

// Both admins must read the same snapshot before either write can run.
async function raceWrites<T>(pool: Pool, write: () => Promise<T>): Promise<T> {
  const gate = await pool.connect();
  try {
    await gate.query('BEGIN');
    await gate.query('LOCK TABLE mcp_settings IN SHARE MODE');
    const pending = write();
    await vi.waitFor(
      async () => {
        const blocked = await gate.query(
          'SELECT DISTINCT pid FROM pg_locks WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid))',
        );
        expect(blocked.rowCount).toBe(2);
      },
      { timeout: 10000 },
    );
    return pending;
  } finally {
    await gate.query('ROLLBACK');
    gate.release();
  }
}
it.skipIf(!url)(
  'only one administrator commits each version, including the first insert',
  async () => {
    const { db, pool, close } = await openRealPostgres(url ?? '', 'mcp_settings');
    try {
      const [{ id: organisationId }] = await db
        .insert(organisations)
        .values({ name: 'Training' })
        .returning();
      const people = await db
        .insert(users)
        .values(
          ['one', 'two'].map((name) => ({
            organisationId,
            email: name + '@example.test',
            status: 'active' as const,
          })),
        )
        .returning();
      await db
        .insert(roleAssignments)
        .values(people.map(({ id }) => ({ organisationId, userId: id, role: 'it_admin' })));
      for (const version of [0, 1]) {
        const changes = await raceWrites(pool, () =>
          Promise.all(
            people.map(({ id }, i) =>
              updateMcpSettings(
                db,
                { id, organisationId, requestId: crypto.randomUUID() },
                policy('roles'),
                { enabled: version === 0, chatgpt: i === 0, claude: i !== 0, version },
              ),
            ),
          ),
        );
        expect(changes.map((c) => c.status).sort()).toEqual(['conflict', 'updated']);
        const saved = await getMcpSettings(db, organisationId);
        expect(changes).toContainEqual({ status: 'updated', settings: saved });
        expect(saved.version).toBe(version + 1);
        expect(await db.select().from(auditEvents)).toHaveLength(version + 1);
      }
    } finally {
      await close();
    }
  },
  30000,
);
