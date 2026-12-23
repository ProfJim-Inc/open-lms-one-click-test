import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, sqlStateOf, SQLSTATE, type OpenTestDb } from './test-db.js';
import { scimTokens } from '../schema.js';
import { verifyScimToken } from '../scim-tokens.js';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

describe('SCIM bearer credentials', () => {
  it('rejects a valid selector with the wrong secret without changing last_used_at', async () => {
    const organisationId = await seedOrganisation(t.db);
    const id = crypto.randomUUID();
    const digest = (secret: string) => createHash('sha256').update(`scim_${id}.${secret}`).digest();
    const correct = digest('A'.repeat(43));
    const lastUsedAt = new Date('2026-01-02T03:04:05Z');
    await t.db.insert(scimTokens).values({
      id,
      organisationId,
      tokenHash: correct.toString('hex'),
      lastUsedAt,
    });

    expect(await verifyScimToken(t.db, id, digest('Q'.repeat(43)))).toBeUndefined();
    const [row] = await t.db.select().from(scimTokens).where(eq(scimTokens.id, id));
    expect(row.lastUsedAt).toEqual(lastUsedAt);
    expect(await verifyScimToken(t.db, id, correct)).toEqual({ id, organisationId });
  });

  it('refuses a plaintext bearer in the digest column', async () => {
    const org = await seedOrganisation(t.db);
    const insert = t.db.execute(sql`
      insert into scim_tokens (organisation_id, token_hash) values (${org}, 'scim_bad_secret')`);
    expect(await sqlStateOf(insert)).toBe(SQLSTATE.check);
  });

  it('requires an existing organisation', async () => {
    const insert = t.db.execute(sql`
      insert into scim_tokens (organisation_id, token_hash)
      values (gen_random_uuid(), repeat('a', 64))`);
    expect(await sqlStateOf(insert)).toBe(SQLSTATE.foreignKey);
  });
});
