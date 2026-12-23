import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDb, seedPerson, type OpenTestDb } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { runCli, type CliDeps } from '../cli.js';
import { SAMPLE_ORGANISATION_ID } from '../ids.js';
import { removeSampleData } from '../remove.js';

// A made-up address with a made-up password, to show neither is ever printed.
const PASSWORD = 'not-a-real-password';
const URL_WITH_PASSWORD = `postgres://sample_user:${PASSWORD}@db.example.test:5432/openlms`;
const ALLOWED = { ALLOW_SAMPLE_DATA: 'true', DATABASE_URL: URL_WITH_PASSWORD };

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  await removeSampleData(t.db, { force: true });
});

interface Run {
  status: number;
  said: string;
  connected: string[];
  closed: number;
}

async function run(args: string[], overrides: Partial<CliDeps> = {}): Promise<Run> {
  const lines: string[] = [];
  const result: Run = { status: -1, said: '', connected: [], closed: 0 };
  result.status = await runCli(args, {
    env: ALLOWED,
    out: (line) => lines.push(line),
    now: () => new Date('2026-12-21T15:45:00Z'),
    readFile: () => undefined,
    connect: (url) => {
      result.connected.push(url);
      return {
        db: t.db,
        close: () => {
          result.closed += 1;
          return Promise.resolve();
        },
      };
    },
    ...overrides,
  });
  result.said = lines.join('\n');
  return result;
}

const samplePeople = async (): Promise<number> =>
  (
    await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.organisationId, SAMPLE_ORGANISATION_ID))
  ).length;

describe('load', () => {
  it('refuses, without connecting, unless the setting allows it', async () => {
    for (const env of [
      {},
      { ALLOW_SAMPLE_DATA: 'false' },
      { ALLOW_SAMPLE_DATA: '1' },
      { ALLOW_SAMPLE_DATA: 'TRUE' },
    ]) {
      const result = await run(['load'], { env: { ...env, DATABASE_URL: URL_WITH_PASSWORD } });

      expect(result.status).toBe(1);
      expect(result.connected).toEqual([]);
      expect(result.said).toContain('ALLOW_SAMPLE_DATA=true');
    }
    expect(await samplePeople()).toBe(0);
  });

  it('writes 50 people as of today when asked for nothing else', async () => {
    const result = await run(['load']);

    expect(result.status).toBe(0);
    expect(await samplePeople()).toBe(50);
    expect(result.said).toContain(
      'Writing 50 sample people to database "openlms" on db.example.test:5432, as of 2026-12-21.',
    );
    expect(result.said).toContain(
      `Loaded organisation ${SAMPLE_ORGANISATION_ID}: 50 people, 13 units`,
    );
  });

  it('says which addresses to give an account to sign in, one for each kind of access', async () => {
    const { said } = await run(['load']);

    expect(said).toContain('ada.alder@example.test');
    expect(said).toMatch(/ada\.alder@example\.test\s+IT admin/);
    expect(said).toMatch(/fenn\.flint@example\.test\s+No role/);
    expect(said.match(/@example\.test/g)).toHaveLength(6);
  });

  it('takes the number of people and the day', async () => {
    const result = await run(['load', '--people=120', '--today=2026-06-01']);

    expect(result.status).toBe(0);
    expect(await samplePeople()).toBe(120);
    expect(result.said).toContain('as of 2026-06-01');
    const people = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.organisationId, SAMPLE_ORGANISATION_ID));
    expect(Math.max(...people.map((p) => p.createdAt.getTime()))).toBeLessThan(
      Date.parse('2026-06-01'),
    );
  });

  it('takes the options after a `--`, as pnpm hands them over', async () => {
    const result = await run(['load', '--', '--people=60']);

    expect(result.status).toBe(0);
    expect(await samplePeople()).toBe(60);
  });

  it('reads the clock only for the day, so two runs on one day write the same', async () => {
    await run(['load'], { now: () => new Date('2026-12-21T00:00:01Z') });
    const morning = await t.db.select().from(schema.users).orderBy(schema.users.id);
    await removeSampleData(t.db);

    await run(['load'], { now: () => new Date('2026-12-21T23:59:59Z') });

    expect(await t.db.select().from(schema.users).orderBy(schema.users.id)).toEqual(morning);
  });

  it('says so, and changes nothing, when the sample is already there', async () => {
    await run(['load']);

    const again = await run(['load', '--people=80']);

    expect(again.status).toBe(0);
    expect(again.said).toContain('already there, with 50 people');
    expect(await samplePeople()).toBe(50);
  });

  it.each([
    ['--people=12', 'people must be a whole number from 50 to 1000000'],
    ['--people=many', 'people must be a whole number from 50 to 1000000'],
    ['--today=yesterday', '--today must be a date written as YYYY-MM-DD'],
    ['--people=', 'people must be a whole number from 50 to 1000000'],
    ['--people=1e3', 'people must be a whole number from 50 to 1000000'],
    ['--people=0x40', 'people must be a whole number from 50 to 1000000'],
    ['--people=50.0', 'people must be a whole number from 50 to 1000000'],
    ['--people= 60', 'people must be a whole number from 50 to 1000000'],
    ['--today=2026-13-45', '--today must be a date written as YYYY-MM-DD'],
    ['--today=2026-02-31', '--today must be a date written as YYYY-MM-DD'],
  ])('refuses %s before it connects, and says nothing else', async (flag, why) => {
    const result = await run(['load', flag]);

    expect(result.status).toBe(1);
    expect(result.said).toBe(`Nothing was changed: ${why}.`);
    expect(result.connected).toEqual([]);
    expect(await samplePeople()).toBe(0);
  });

  it('says it loaded, though closing the connection then fails', async () => {
    const result = await run(['load'], {
      connect: () => ({ db: t.db, close: () => Promise.reject(new Error('already closed')) }),
    });

    expect(result.status).toBe(0);
    expect(result.said).toContain('Loaded organisation');
    expect(result.said).not.toContain('Nothing was changed');
  });

  it('closes the connection, also when it fails', async () => {
    const failing = { ...t.db, transaction: () => Promise.reject(new Error('no')) } as never;
    let closed = 0;
    const close = () => {
      closed += 1;
      return Promise.resolve();
    };

    expect((await run(['load'])).closed).toBe(1);
    expect((await run(['load'], { connect: () => ({ db: failing, close }) })).status).toBe(1);
    expect(closed).toBe(1);
  });
});

describe('remove', () => {
  it('needs no setting: taking the sample out is always allowed', async () => {
    await run(['load']);

    const result = await run(['remove'], { env: { DATABASE_URL: URL_WITH_PASSWORD } });

    expect(result.status).toBe(0);
    expect(result.said).toBe(
      'Removed the sample organisation: 50 people and everything of theirs.',
    );
    expect(await samplePeople()).toBe(0);
  });

  it('says there is nothing to remove', async () => {
    const result = await run(['remove']);

    expect(result.status).toBe(0);
    expect(result.said).toBe('There is no sample organisation here. Nothing was changed.');
  });

  it('stops when the sample organisation holds rows of someone else, until forced', async () => {
    await run(['load']);
    await seedPerson(t.db, SAMPLE_ORGANISATION_ID);

    const stopped = await run(['remove']);
    const forced = await run(['remove', '--force']);

    expect(stopped.status).toBe(1);
    expect(stopped.said).toContain('1 in users');
    expect(stopped.said).toContain('--force');
    expect(forced.status).toBe(0);
    expect(await samplePeople()).toBe(0);
  });
});

describe('either command', () => {
  it.each([
    [[]],
    [['seed']],
    [['load', 'remove']],
    [['load', '--nonsense']],
    [['load', '--force']],
    [['remove', '--people=60']],
    [['remove', '--today=2026-01-01']],
  ])('explains itself for %j and connects to nothing', async (args) => {
    const result = await run(args);

    expect(result.status).toBe(2);
    expect(result.said).toContain('Usage: load');
    expect(result.connected).toEqual([]);
  });

  it('says when there is no database address', async () => {
    const result = await run(['remove'], { env: {} });
    const noFile = await run(['remove', '--address-from=.env'], {
      env: {},
      readFile: () => undefined,
    });

    expect(result.status).toBe(1);
    expect(result.said).toBe('DATABASE_URL is not set.');
    expect(noFile.said).toBe('DATABASE_URL is not set.');
  });

  describe('with --address-from', () => {
    const FILE = `ALLOW_SAMPLE_DATA=true\nDATABASE_URL="${URL_WITH_PASSWORD}"\n`;
    const readFile = (path: string) => (path === '../../.env' ? FILE : undefined);

    it('takes the database address from the file when the environment has none', async () => {
      const result = await run(['load', '--address-from=../../.env', '--people=60'], {
        env: { ALLOW_SAMPLE_DATA: 'true' },
        readFile,
      });

      expect(result.status).toBe(0);
      expect(result.connected).toEqual([URL_WITH_PASSWORD]);
      expect(await samplePeople()).toBe(60);
    });

    it('prefers the address in the environment', async () => {
      const own = 'postgres://u:p@other.example.test/lms';

      const result = await run(['remove', '--address-from=../../.env'], {
        env: { DATABASE_URL: own },
        readFile,
      });

      expect(result.connected).toEqual([own]);
    });

    it('is not allowed to load by a setting in that file', async () => {
      const result = await run(['load', '--address-from=../../.env'], { env: {}, readFile });

      expect(result.status).toBe(1);
      expect(result.said).toContain('Nothing was written');
      expect(result.connected).toEqual([]);
    });
  });

  it('never prints the password or the user name of the database address', async () => {
    const loaded = await run(['load']);
    const removed = await run(['remove']);
    const failed = await run(['load'], {
      connect: () => {
        throw Object.assign(new Error(`connect failed for ${URL_WITH_PASSWORD}`), {
          code: 'ECONNREFUSED',
        });
      },
    });

    for (const { said } of [loaded, removed, failed]) {
      expect(said).not.toContain(PASSWORD);
      expect(said).not.toContain('sample_user');
    }
    expect(failed.status).toBe(1);
    expect(failed.said).toBe('Nothing was changed: the database did not answer.');
  });

  // A password with a `/` or an `@` that was not encoded moves where a parser sees the host.
  it.each([
    `not a url ${PASSWORD}`,
    `postgres://sample_user:123/${PASSWORD}@db.example.test:5432/openlms`,
    `postgres://sample_user:/${PASSWORD}@db.example.test/openlms`,
    `postgres://sample_user:p@${PASSWORD}@db.example.test/openlms`,
    `postgres://sample_user:p?${PASSWORD}@db.example.test/openlms`,
    `postgres://db.example.test/openlms?user=sample_user@${PASSWORD}`,
  ])('describes the address %s without printing any of it', async (address) => {
    const result = await run(['load'], { env: { ...ALLOWED, DATABASE_URL: address } });

    expect(result.said).toContain('to the database in DATABASE_URL,');
    expect(result.said).not.toContain(PASSWORD);
    expect(result.said).not.toContain('sample_user');
  });

  it('names the host and the database of a plain address, with or without a port', async () => {
    const said = async (address: string) =>
      (await run(['remove', '--force'], { env: { DATABASE_URL: address } })).status === 0 &&
      (await run(['load'], { env: { ...ALLOWED, DATABASE_URL: address } })).said;

    expect(await said('postgresql://u:p@localhost/lms')).toContain('database "lms" on localhost,');
    expect(await said(`postgres://db.example.test/lms?password=${PASSWORD}`)).toContain(
      'to database "lms" on db.example.test, as of',
    );
    expect(await said('postgres://u:p@[::1]:5432/lms?sslmode=require')).toContain(
      'database "lms" on [::1]:5432,',
    );
  });

  it('tells a database failure by its code, never by its message', async () => {
    const failing = (error: Error) =>
      run(['remove'], {
        connect: () => {
          throw error;
        },
      });
    const query = Object.assign(
      new Error('Failed query: insert into users values ($1) params: pat@example.test'),
      {
        query: 'insert into users',
        params: ['pat@example.test'],
        cause: Object.assign(new Error('duplicate key'), {
          code: '23505',
          constraint: 'users_email_unique',
        }),
      },
    );

    expect((await failing(query)).said).toBe(
      'Nothing was changed: the database answered error 23505 (users_email_unique).',
    );
    expect((await failing(Object.assign(new Error('x'), { code: '42P01' }))).said).toContain(
      'the tables are not there yet',
    );
    expect((await failing(new Error('secret detail'))).said).toBe(
      'Nothing was changed: something unexpected went wrong.',
    );
  });
});
