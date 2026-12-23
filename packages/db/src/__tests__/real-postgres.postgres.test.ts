import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { openRealPostgres } from './real-postgres.js';

// These need TEST_POSTGRES_URL, a real Postgres whose user may create a database.
const url = process.env.TEST_POSTGRES_URL;

async function databasesNamed(prefix: string): Promise<number> {
  const server = new pg.Pool({ connectionString: url, max: 1 });
  try {
    const { rows } = await server.query<{ found: number }>(
      'select count(*)::int as found from pg_database where starts_with(datname, $1)',
      [prefix],
    );
    return rows[0].found;
  } finally {
    await server.end();
  }
}

const newPrefix = () => `own_${crypto.randomUUID().slice(0, 8)}`;

describe.skipIf(!url)('a database of its own for a test', () => {
  it('is there until it is closed', async () => {
    const prefix = newPrefix();

    const opened = await openRealPostgres(url ?? '', prefix);
    expect(await databasesNamed(prefix)).toBe(1);
    await opened.close();

    expect(await databasesNamed(prefix)).toBe(0);
  });

  it('is not left behind when it cannot be migrated, and the reason is thrown', async () => {
    const prefix = newPrefix();

    await expect(openRealPostgres(url ?? '', prefix, 'no-such-folder')).rejects.toThrow(
      "Can't find meta/_journal.json file",
    );

    expect(await databasesNamed(prefix)).toBe(0);
  });
});

describe('a server that is not there', () => {
  it('is told as the reason, without waiting for a cleanup that cannot work', async () => {
    const nobody = 'postgres://nobody:nothing@127.0.0.1:1/none';

    await expect(openRealPostgres(nobody, newPrefix())).rejects.toMatchObject({
      code: 'ECONNREFUSED',
    });
  });
});
