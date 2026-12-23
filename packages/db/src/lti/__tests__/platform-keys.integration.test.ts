import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ltiPolicy } from '../../__tests__/lti-seeds.js';
import { auditAbout, seedActor } from '../../__tests__/people.js';
import {
  openTestDb,
  seedOrganisation,
  sqlStateOf,
  SQLSTATE,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { ltiPlatformKeys } from '../../schema.js';
import {
  KEEP_PUBLISHED_SECONDS,
  PUBLISH_AHEAD_SECONDS,
  publishedPlatformKeys,
  rotatePlatformKey,
  signingPlatformKey,
  storeFirstPlatformKey,
} from '../platform-keys.js';

// Keys are the install's, not an organisation's: each test starts from none.
let t: OpenTestDb;

beforeEach(async () => {
  t = await openTestDb();
});

afterEach(async () => {
  await t.close();
});

const newKey = () => {
  const kid = crypto.randomUUID();
  return { kid, publicJwk: { kty: 'RSA', kid }, sealedPrivateKey: `v1.test.${kid}` };
};

/** Moves every key's times back, as if that long had gone by. */
const passTime = (seconds: number) =>
  t.db.execute(sql`update lti_platform_keys set
    created_at = created_at - make_interval(secs => ${seconds}),
    signs_from = signs_from - make_interval(secs => ${seconds}),
    signs_until = signs_until - make_interval(secs => ${seconds}),
    published_until = published_until - make_interval(secs => ${seconds})`);

const kids = async () => (await publishedPlatformKeys(t.db)).map((key) => key.kid);

async function rotated() {
  const org = await seedOrganisation(t.db);
  const actor = await seedActor(t.db, org, 'it_admin');
  const first = await storeFirstPlatformKey(t.db, newKey());
  const next = await rotatePlatformKey(t.db, actor, ltiPolicy, newKey());
  if (!next) {
    throw new Error('the key was not rotated');
  }
  return { actor, first, next };
}

describe('the first platform key', () => {
  it('signs at once and is published', async () => {
    expect(await signingPlatformKey(t.db)).toBeUndefined();
    const first = await storeFirstPlatformKey(t.db, newKey());
    expect((await signingPlatformKey(t.db))?.kid).toBe(first.kid);
    expect(await kids()).toEqual([first.kid]);
  });

  it('is stored once when two processes race to make it', async () => {
    const [a, b] = await Promise.all([
      storeFirstPlatformKey(t.db, newKey()),
      storeFirstPlatformKey(t.db, newKey()),
    ]);
    expect(a.kid).toBe(b.kid);
    expect(await t.db.select().from(ltiPlatformKeys)).toHaveLength(1);
  });

  it('cannot be joined by a second key without an end, whatever writes it', async () => {
    await storeFirstPlatformKey(t.db, newKey());
    expect(await sqlStateOf(t.db.insert(ltiPlatformKeys).values(newKey()))).toBe(SQLSTATE.unique);
  });

  it('refuses a private key that is not sealed', async () => {
    const key = { ...newKey(), sealedPrivateKey: '{"kty":"RSA","d":"x"}' };
    expect(await sqlStateOf(t.db.insert(ltiPlatformKeys).values(key))).toBe(SQLSTATE.check);
  });
});

describe('rotating the platform key', () => {
  it('publishes the next key at once and keeps signing with the old one until tools can know it', async () => {
    const { first, next } = await rotated();
    expect(await kids()).toEqual([first.kid, next.kid]);
    expect((await signingPlatformKey(t.db))?.kid).toBe(first.kid);
    await passTime(PUBLISH_AHEAD_SECONDS - 5);
    expect((await signingPlatformKey(t.db))?.kid).toBe(first.kid);
    await passTime(10);
    expect((await signingPlatformKey(t.db))?.kid).toBe(next.kid);
  });

  it('keeps the old key published long after it stops signing, then drops it', async () => {
    const { first, next } = await rotated();
    await passTime(PUBLISH_AHEAD_SECONDS + KEEP_PUBLISHED_SECONDS - 5);
    expect(await kids()).toEqual([first.kid, next.kid]);
    await passTime(10);
    expect(await kids()).toEqual([next.kid]);
  });

  it('counts the time tools get from the rotation itself, however long it waited', async () => {
    const { actor } = await rotated();
    const next = await t.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_sleep(1.5)`);
      return rotatePlatformKey(tx as unknown as typeof t.db, actor, ltiPolicy, newKey());
    });
    const ahead = ((next?.signsFrom.getTime() ?? 0) - Date.now()) / 1000;
    expect(ahead).toBeGreaterThan(PUBLISH_AHEAD_SECONDS - 1);
  });

  it('records who rotated the key', async () => {
    const { actor, next } = await rotated();
    expect(await auditAbout(t.db, next.kid)).toEqual([
      expect.objectContaining({ action: 'lti_key.rotated', actorId: actor.id, details: {} }),
    ]);
  });

  it('never leaves two keys without an end when rotations run together', async () => {
    const { actor } = await rotated();
    await Promise.all([
      rotatePlatformKey(t.db, actor, ltiPolicy, newKey()),
      rotatePlatformKey(t.db, actor, ltiPolicy, newKey()),
    ]);
    const open = await t.db.execute(
      sql`select kid from lti_platform_keys where signs_until is null`,
    );
    expect(open.rows).toHaveLength(1);
    expect(await kids()).toHaveLength(4);
  });

  it('a rotation before the last one signs hands over no earlier than that key began', async () => {
    const { actor, next } = await rotated();
    const latest = await rotatePlatformKey(t.db, actor, ltiPolicy, newKey());
    const [middle] = (await publishedPlatformKeys(t.db)).filter((key) => key.kid === next.kid);
    expect(middle.signsUntil?.getTime()).toBeGreaterThanOrEqual(middle.signsFrom.getTime());
    expect(latest?.signsFrom.getTime()).toBeGreaterThanOrEqual(middle.signsFrom.getTime());
  });

  it('is refused to someone who may not manage the platform', async () => {
    const org = await seedOrganisation(t.db);
    const admin = await seedActor(t.db, org, 'admin');
    await storeFirstPlatformKey(t.db, newKey());
    expect(await rotatePlatformKey(t.db, admin, ltiPolicy, newKey())).toBeUndefined();
    expect(await kids()).toHaveLength(1);
  });
});
