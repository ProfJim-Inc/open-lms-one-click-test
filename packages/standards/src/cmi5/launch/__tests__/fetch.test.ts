import { describe, expect, it } from 'vitest';
import { authorizeCmi5Request, cmi5AuthorizationGrantId } from '../authorize.js';
import { sameDigest } from '../crypto.js';
import {
  type Cmi5FetchGrant,
  cmi5FetchGrantId,
  issueCmi5FetchGrant,
  redeemCmi5FetchGrant,
} from '../fetch.js';

const NOW = Date.UTC(2026, 11, 22, 9, 0, 0);
const SECOND = 1000;
const ISSUE = {
  sessionId: 'session-1',
  registration: '760e3480-ba55-4991-94b0-01820dbd23a2',
  activityId: 'https://lms.example.org/cmi5/c/au/intro',
  now: NOW,
  fetchLifetimeSeconds: 300,
  tokenLifetimeSeconds: 3600,
};

async function issued(): Promise<{ grant: Cmi5FetchGrant; fetchKey: string }> {
  return issueCmi5FetchGrant(ISSUE);
}

async function redeemed(): Promise<{ grant: Cmi5FetchGrant; token: string }> {
  const { grant, fetchKey } = await issued();
  const answer = await redeemCmi5FetchGrant(grant, {
    method: 'POST',
    fetchKey,
    now: NOW,
    sessionOpen: true,
  });
  if (answer.grant === undefined || answer.body === null || !('auth-token' in answer.body)) {
    throw new Error('the first POST did not return a token');
  }
  return { grant: answer.grant, token: answer.body['auth-token'] };
}

function basic(token: string): string {
  return `Basic ${token}`;
}

describe('issueCmi5FetchGrant (8.2)', () => {
  it('returns a grant record and a fetch key the record does not hold', async () => {
    const { grant, fetchKey } = await issued();
    expect(grant).toMatchObject({
      sessionId: 'session-1',
      registration: ISSUE.registration,
      activityId: ISSUE.activityId,
      issuedAt: '2026-12-22T09:00:00.000Z',
      fetchExpiresAt: '2026-12-22T09:05:00.000Z',
      tokenLifetimeSeconds: 3600,
      tokenDigest: null,
      tokenExpiresAt: null,
      redeemedAt: null,
      revision: 0,
    });
    const secret = fetchKey.split('.')[1] ?? '';
    expect(secret.length).toBeGreaterThanOrEqual(43);
    expect(JSON.stringify(grant)).not.toContain(secret);
    expect(cmi5FetchGrantId(fetchKey)).toBe(grant.id);
  });

  it('draws a new random value for every grant id and key', async () => {
    const first = await issued();
    const second = await issued();
    expect(first.grant.id).not.toBe(second.grant.id);
    expect(first.fetchKey).not.toBe(second.fetchKey);
  });

  it('takes randomness from the given source', async () => {
    const lengths: number[] = [];
    const random = (length: number): Uint8Array => {
      lengths.push(length);
      return new Uint8Array(length).fill(lengths.length);
    };
    const { grant, fetchKey } = await issueCmi5FetchGrant({ ...ISSUE, random });
    expect(lengths).toEqual([16, 32]);
    expect(fetchKey.startsWith(`${grant.id}.`)).toBe(true);
  });

  it('refuses a random source that returns too few bytes', async () => {
    const random = (length: number): Uint8Array => new Uint8Array(length - 1);
    await expect(issueCmi5FetchGrant({ ...ISSUE, random })).rejects.toThrow(/random source/);
  });

  it('refuses lifetimes that are not positive whole seconds', async () => {
    for (const fetchLifetimeSeconds of [0, -1, 1.5, Number.POSITIVE_INFINITY]) {
      await expect(issueCmi5FetchGrant({ ...ISSUE, fetchLifetimeSeconds })).rejects.toThrow(
        /lifetime/,
      );
    }
    await expect(issueCmi5FetchGrant({ ...ISSUE, tokenLifetimeSeconds: 0 })).rejects.toThrow(
      /lifetime/,
    );
  });

  it('reads no key from text that is not a fetch key', () => {
    for (const text of ['', 'abc', '.abc', 'abc.', 'a.b.c', 'a b.c']) {
      expect(cmi5FetchGrantId(text), text).toBeUndefined();
    }
  });
});

describe('sameDigest', () => {
  it('is true only for equal digests, a longer one with the same start included', () => {
    expect(sameDigest('ab12', 'ab12')).toBe(true);
    expect(sameDigest('ab12', 'ab13')).toBe(false);
    expect(sameDigest('ab12', 'ab1234')).toBe(false);
  });
});

describe('redeemCmi5FetchGrant (8.2.1, 8.2.3)', () => {
  it('refuses GET with 405, so no token is cached (8.2.1)', async () => {
    const { grant, fetchKey } = await issued();
    const answer = await redeemCmi5FetchGrant(grant, {
      method: 'GET',
      fetchKey,
      now: NOW,
      sessionOpen: true,
    });
    expect(answer.status).toBe(405);
    expect(answer.headers.Allow).toBe('POST');
    expect(answer.grant).toBeUndefined();
  });

  it('returns 200 and an auth-token as JSON the first time, and keeps only a digest (8.2.1, 8.2.2)', async () => {
    const { grant, fetchKey } = await issued();
    const answer = await redeemCmi5FetchGrant(grant, {
      method: 'post',
      fetchKey,
      now: NOW,
      sessionOpen: true,
    });
    expect(answer.status).toBe(200);
    expect(answer.headers['Content-Type']).toBe('application/json');
    expect(answer.headers['Cache-Control']).toBe('no-store');
    const token =
      answer.body !== null && 'auth-token' in answer.body ? answer.body['auth-token'] : '';
    const [id, secret] = atob(token).split(':');
    expect(id).toBe(grant.id);
    expect(secret?.length).toBeGreaterThanOrEqual(43);
    expect(answer.grant).toMatchObject({
      redeemedAt: '2026-12-22T09:00:00.000Z',
      tokenExpiresAt: '2026-12-22T10:00:00.000Z',
      revision: 1,
    });
    expect(answer.grant?.tokenDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(answer.grant)).not.toContain(secret);
  });

  it('answers error-code 1 to a second call, and to a call after the fetch lifetime (8.2.3.1)', async () => {
    const { grant, fetchKey } = await issued();
    const first = await redeemCmi5FetchGrant(grant, {
      method: 'POST',
      fetchKey,
      now: NOW,
      sessionOpen: true,
    });
    const again = await redeemCmi5FetchGrant(first.grant, {
      method: 'POST',
      fetchKey,
      now: NOW,
      sessionOpen: true,
    });
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ 'error-code': '1' });
    expect(again.grant).toBeUndefined();
    const late = await redeemCmi5FetchGrant(grant, {
      method: 'POST',
      fetchKey,
      now: NOW + 301 * SECOND,
      sessionOpen: true,
    });
    expect(late.body).toMatchObject({ 'error-code': '1' });
    const lastMoment = await redeemCmi5FetchGrant(grant, {
      method: 'POST',
      fetchKey,
      now: NOW + 300 * SECOND,
      sessionOpen: true,
    });
    expect(lastMoment.body).toHaveProperty('auth-token');
  });

  it('answers error-code 1 when the session is already over (8.2.3.2)', async () => {
    const { grant, fetchKey } = await issued();
    const answer = await redeemCmi5FetchGrant(grant, {
      method: 'POST',
      fetchKey,
      now: NOW,
      sessionOpen: false,
    });
    expect(answer.body).toMatchObject({ 'error-code': '1' });
  });

  it('answers error-code 2 for an unknown grant or a wrong key (8.2.3.2)', async () => {
    const { grant, fetchKey } = await issued();
    const other = await issued();
    const unknown = await redeemCmi5FetchGrant(undefined, {
      method: 'POST',
      fetchKey,
      now: NOW,
      sessionOpen: true,
    });
    expect(unknown.status).toBe(200);
    expect(unknown.body).toMatchObject({ 'error-code': '2' });
    const wrong = await redeemCmi5FetchGrant(grant, {
      method: 'POST',
      fetchKey: other.fetchKey,
      now: NOW,
      sessionOpen: true,
    });
    expect(wrong.body).toMatchObject({ 'error-code': '2' });
    const renamed = `${other.grant.id}.${fetchKey.split('.')[1] ?? ''}`;
    const misdirected = await redeemCmi5FetchGrant(grant, {
      method: 'POST',
      fetchKey: renamed,
      now: NOW,
      sessionOpen: true,
    });
    expect(misdirected.body).toMatchObject({ 'error-code': '2' });
    const tampered = `${grant.id}.${'A'.repeat(43)}`;
    const forged = await redeemCmi5FetchGrant(grant, {
      method: 'POST',
      fetchKey: tampered,
      now: NOW,
      sessionOpen: true,
    });
    expect(forged.body).toMatchObject({ 'error-code': '2' });
    expect(typeof (forged.body as { 'error-text': unknown })['error-text']).toBe('string');
  });
});

describe('authorizeCmi5Request (8.2.1: Basic authentication, limited to the session)', () => {
  it('accepts the token in a Basic header, the scheme in any case', async () => {
    const { grant, token } = await redeemed();
    expect(cmi5AuthorizationGrantId(basic(token))).toBe(grant.id);
    const answer = await authorizeCmi5Request(grant, {
      authorization: basic(token),
      now: NOW,
      sessionOpen: true,
    });
    expect(answer).toEqual({ ok: true, grant });
    const lower = await authorizeCmi5Request(grant, {
      authorization: `basic  ${token}`,
      now: NOW,
      sessionOpen: true,
    });
    expect(lower.ok).toBe(true);
  });

  it('refuses a missing, malformed or other scheme header', async () => {
    const { grant, token } = await redeemed();
    for (const authorization of [
      undefined,
      '',
      'Basic',
      `Bearer ${token}`,
      'Basic %%%',
      `Basic ${btoa('no-colon')}`,
    ]) {
      const answer = await authorizeCmi5Request(grant, {
        authorization,
        now: NOW,
        sessionOpen: true,
      });
      expect(answer, String(authorization)).toMatchObject({ ok: false, status: 401 });
      expect(cmi5AuthorizationGrantId(authorization)).toBeUndefined();
    }
  });

  it('tells a missing header from a malformed one', async () => {
    const { grant } = await redeemed();
    const reasons = [];
    for (const authorization of [undefined, ' ', 'Basic']) {
      const answer = await authorizeCmi5Request(grant, {
        authorization,
        now: NOW,
        sessionOpen: true,
      });
      reasons.push(answer.ok ? 'accepted' : answer.reason);
    }
    expect(reasons).toEqual(['missing', 'missing', 'malformed']);
  });

  it('refuses a wrong secret, and a token checked against another grant', async () => {
    const { grant, token } = await redeemed();
    const other = await redeemed();
    const [id] = atob(token).split(':');
    const wrong = basic(btoa(`${id}:${'B'.repeat(43)}`));
    expect(
      await authorizeCmi5Request(grant, { authorization: wrong, now: NOW, sessionOpen: true }),
    ).toMatchObject({
      ok: false,
      reason: 'wrong-secret',
    });
    expect(
      await authorizeCmi5Request(other.grant, {
        authorization: basic(token),
        now: NOW,
        sessionOpen: true,
      }),
    ).toMatchObject({ ok: false, reason: 'unknown-grant' });
    expect(
      await authorizeCmi5Request(undefined, {
        authorization: basic(token),
        now: NOW,
        sessionOpen: true,
      }),
    ).toMatchObject({ ok: false, reason: 'unknown-grant' });
  });

  it('refuses a grant whose token was never fetched', async () => {
    const { grant } = await issued();
    const fake = basic(btoa(`${grant.id}:${'C'.repeat(43)}`));
    expect(
      await authorizeCmi5Request(grant, { authorization: fake, now: NOW, sessionOpen: true }),
    ).toMatchObject({
      ok: false,
      reason: 'not-fetched',
    });
  });

  it('refuses the token after its lifetime and once the session is over', async () => {
    const { grant, token } = await redeemed();
    const authorization = basic(token);
    expect(
      (
        await authorizeCmi5Request(grant, {
          authorization,
          now: NOW + 3600 * SECOND,
          sessionOpen: true,
        })
      ).ok,
    ).toBe(true);
    expect(
      await authorizeCmi5Request(grant, {
        authorization,
        now: NOW + 3601 * SECOND,
        sessionOpen: true,
      }),
    ).toMatchObject({ ok: false, reason: 'expired' });
    expect(
      await authorizeCmi5Request(grant, { authorization, now: NOW, sessionOpen: false }),
    ).toMatchObject({ ok: false, reason: 'session-closed' });
  });
});
