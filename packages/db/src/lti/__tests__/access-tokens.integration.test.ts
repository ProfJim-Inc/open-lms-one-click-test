import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { digest, secret, seedLtiTool } from '../../__tests__/lti-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { ltiAccessTokens, ltiAssertions, ltiTools } from '../../schema.js';
import { ACCESS_TOKEN_SECONDS, findLtiAccess, grantLtiAccessToken } from '../access-tokens.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const grant = (toolId: string, jti = crypto.randomUUID()) => ({
  toolId,
  organisationId: org,
  key: { jwksUrl: 'https://tool.example.test/jwks', publicJwk: null },
  jti,
  assertionExpiresAt: new Date(Date.now() + 60_000),
  tokenHash: digest(secret()),
  scopes: ['https://purl.imsglobal.org/spec/lti-ags/scope/score'],
});

describe('issuing an access token', () => {
  it('issues an hour’s token that finds the tool and its scopes', async () => {
    const tool = await seedLtiTool(t.db, org);
    const request = grant(tool.id);
    const issued = await grantLtiAccessToken(t.db, request);
    expect(issued.status).toBe('issued');
    if (issued.status === 'issued') {
      const left = (issued.expiresAt.getTime() - Date.now()) / 1000;
      expect(left).toBeGreaterThan(ACCESS_TOKEN_SECONDS - 60);
      expect(left).toBeLessThanOrEqual(ACCESS_TOKEN_SECONDS);
    }
    expect(await findLtiAccess(t.db, request.tokenHash)).toEqual({
      toolId: tool.id,
      organisationId: org,
      scopes: request.scopes,
    });
  });

  it('refuses an assertion seen before and issues no second token', async () => {
    const tool = await seedLtiTool(t.db, org);
    const jti = crypto.randomUUID();
    expect((await grantLtiAccessToken(t.db, grant(tool.id, jti))).status).toBe('issued');
    const replay = grant(tool.id, jti);
    expect(await grantLtiAccessToken(t.db, replay)).toEqual({ status: 'replayed' });
    expect(await findLtiAccess(t.db, replay.tokenHash)).toBeUndefined();
  });

  it.each([
    ['another key', { jwksUrl: 'https://tool.example.test/new-jwks' }],
    ['a pasted key', { jwksUrl: null, publicJwk: { kty: 'RSA', n: 'n', e: 'AQAB' } }],
  ])('gives none when the tool got %s after the assertion was checked', async (_what, key) => {
    const tool = await seedLtiTool(t.db, org);
    const request = grant(tool.id);
    await t.db.update(ltiTools).set(key).where(eq(ltiTools.id, tool.id));
    expect(await grantLtiAccessToken(t.db, request)).toEqual({ status: 'key_changed' });
    expect(await findLtiAccess(t.db, request.tokenHash)).toBeUndefined();
  });

  it('knows a pasted key again whatever the order of its members', async () => {
    const publicJwk = { kty: 'RSA', n: 'n', e: 'AQAB' };
    const tool = await seedLtiTool(t.db, org, { jwksUrl: null, publicJwk });
    const key = { jwksUrl: null, publicJwk: { e: 'AQAB', n: 'n', kty: 'RSA' } };
    expect((await grantLtiAccessToken(t.db, { ...grant(tool.id), key })).status).toBe('issued');
  });

  it('lets two tools use the same jti', async () => {
    const [a, b] = [await seedLtiTool(t.db, org), await seedLtiTool(t.db, org)];
    const jti = crypto.randomUUID();
    expect((await grantLtiAccessToken(t.db, grant(a.id, jti))).status).toBe('issued');
    expect((await grantLtiAccessToken(t.db, grant(b.id, jti))).status).toBe('issued');
  });

  it('issues one token when the same assertion is posted twice at once', async () => {
    const tool = await seedLtiTool(t.db, org);
    const jti = crypto.randomUUID();
    const results = await Promise.all([
      grantLtiAccessToken(t.db, grant(tool.id, jti)),
      grantLtiAccessToken(t.db, grant(tool.id, jti)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['issued', 'replayed']);
  });

  it('keeps a spent assertion past its expiry, so clock leeway cannot reopen it', async () => {
    const tool = await seedLtiTool(t.db, org);
    const jti = crypto.randomUUID();
    await grantLtiAccessToken(t.db, { ...grant(tool.id, jti), assertionExpiresAt: new Date() });
    await t.db.execute(sql`update lti_assertions set expires_at = now() - interval '61 seconds'
      where jti = ${jti}`);
    expect(await grantLtiAccessToken(t.db, grant(tool.id, jti))).toEqual({ status: 'replayed' });
  });

  it('prunes assertions and tokens long expired', async () => {
    const tool = await seedLtiTool(t.db, org);
    const old = grant(tool.id);
    await grantLtiAccessToken(t.db, old);
    await t.db.execute(sql`update lti_assertions set expires_at = now() - interval '1 hour'
      where jti = ${old.jti}`);
    await t.db.execute(sql`update lti_access_tokens set expires_at = now() - interval '1 second'
      where token_hash = ${old.tokenHash}`);
    await grantLtiAccessToken(t.db, grant(tool.id));
    expect(await t.db.select().from(ltiAssertions).where(eq(ltiAssertions.jti, old.jti))).toEqual(
      [],
    );
    expect(
      await t.db.select().from(ltiAccessTokens).where(eq(ltiAccessTokens.tokenHash, old.tokenHash)),
    ).toEqual([]);
  });
});

describe('using an access token', () => {
  it('finds nothing once the token has expired', async () => {
    const tool = await seedLtiTool(t.db, org);
    const request = grant(tool.id);
    await grantLtiAccessToken(t.db, request);
    await t.db.execute(sql`update lti_access_tokens set expires_at = now() - interval '1 second'
      where token_hash = ${request.tokenHash}`);
    expect(await findLtiAccess(t.db, request.tokenHash)).toBeUndefined();
  });

  it('finds nothing once the tool is removed', async () => {
    const tool = await seedLtiTool(t.db, org);
    const request = grant(tool.id);
    await grantLtiAccessToken(t.db, request);
    await t.db.update(ltiTools).set({ removedAt: new Date() }).where(eq(ltiTools.id, tool.id));
    expect(await findLtiAccess(t.db, request.tokenHash)).toBeUndefined();
  });
});
