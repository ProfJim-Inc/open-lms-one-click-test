import { type ContextPacket } from '@open-lms/contracts';
import { createLocalJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { LAUNCH_ISSUER as ISSUER, testLaunchKey } from '../../../__tests__/launch-key.js';
import { type LaunchKey } from '../launch-keys.js';
import { signLaunchPacket, type LaunchToSign } from '../launch-signing.js';

const COACH_ORIGIN = 'https://coach.example.test';
const COACH_PROFILE = 'coach-profile-7';
const ISSUED = new Date('2026-12-21T10:00:00.000Z');
const minutes = (n: number) => n * 60 * 1000;
const at = (offsetMs: number) => new Date(ISSUED.getTime() + offsetMs);

const PACKET: ContextPacket = {
  version: 1,
  item: { id: '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02', kind: 'coach' },
  attemptId: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c03',
  resultUrl: 'https://lms.example.test/api/results',
  locale: 'en-GB',
  learner: { role: 'Account Executive' },
  weakSkills: [
    {
      skillId: '1d2e3f40-5a6b-4c7d-8e9f-0a1b2c3d4e10',
      name: 'Negotiation',
      level: 2,
      target: 4,
    },
  ],
  context: { deals: [{ id: 'deal-42', title: 'Riverside renewal, stuck on price' }] },
  issuedAt: ISSUED.toISOString(),
  expiresAt: at(minutes(15)).toISOString(),
};

let key: LaunchKey;
let privateD: string;

beforeAll(async () => {
  ({ key, privateD } = await testLaunchKey());
});

const launch = (more: Partial<LaunchToSign> = {}): LaunchToSign => ({
  packet: PACKET,
  audience: COACH_ORIGIN,
  target: COACH_PROFILE,
  now: at(minutes(1)),
  ...more,
});

const verify = (token: string, now = at(minutes(1))) =>
  jwtVerify(token, createLocalJWKSet(key.publicKeys), {
    issuer: ISSUER,
    audience: COACH_ORIGIN,
    typ: 'lms-context+jwt',
    algorithms: ['ES256'],
    currentDate: now,
  });

describe('signLaunchPacket', () => {
  it('signs a token that verifies against the published key set', async () => {
    const token = await signLaunchPacket(key, launch());
    await expect(verify(token)).resolves.toBeDefined();
  });

  it('carries the claims the contract names, and only those', async () => {
    const { payload } = await verify(await signLaunchPacket(key, launch()));

    expect(payload).toEqual({
      iss: ISSUER,
      aud: COACH_ORIGIN,
      tgt: COACH_PROFILE,
      jti: PACKET.attemptId,
      iat: at(minutes(1)).getTime() / 1000,
      exp: Date.parse(PACKET.expiresAt) / 1000,
      ctx: PACKET,
    });
  });

  it('takes jti from the packet, so it always equals ctx.attemptId', async () => {
    const { payload } = await verify(await signLaunchPacket(key, launch()));
    expect(payload.jti).toBe((payload.ctx as ContextPacket).attemptId);
  });

  it('never lets the token outlive the packet or 15 minutes', async () => {
    const { payload } = await verify(await signLaunchPacket(key, launch({ now: ISSUED })));
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(900);
  });

  it('names the algorithm, the key and the token type in the header', async () => {
    const token = await signLaunchPacket(key, launch());
    expect(decodeProtectedHeader(token)).toEqual({
      alg: 'ES256',
      kid: key.keyId,
      typ: 'lms-context+jwt',
    });
  });

  it('is refused by a verifier once the packet has expired', async () => {
    const token = await signLaunchPacket(key, launch());
    await expect(verify(token, at(minutes(16)))).rejects.toThrow(/exp/);
  });
});

describe('signLaunchPacket refuses', () => {
  const longLived = { ...PACKET, expiresAt: at(minutes(16)).toISOString() };

  it.each([
    ['a packet that lives over 15 minutes', launch({ packet: longLived }), /contract/],
    [
      'a packet that breaks the contract',
      launch({ packet: { ...PACKET, version: 2 as 1 } }),
      /contract/,
    ],
    ['a packet that has expired', launch({ now: at(minutes(15)) }), /expired/],
    ['a clock before the packet was issued', launch({ now: at(-minutes(1)) }), /15 minutes/],
    ['an audience that is a full URL', launch({ audience: `${COACH_ORIGIN}/session/x` }), /origin/],
    ['an audience that is not a URL', launch({ audience: 'coach' }), /origin/],
    ['an empty target', launch({ target: '' }), /target/],
  ])('%s', async (_, input, reason) => {
    await expect(signLaunchPacket(key, input)).rejects.toThrow(reason);
  });

  it('without the packet or the key in the error', async () => {
    const err = await signLaunchPacket(key, launch({ packet: longLived })).catch(
      (e: unknown) => e as Error,
    );

    expect(err?.message).not.toContain(PACKET.learner.role);
    expect(err?.message).not.toContain(privateD);
    expect(err?.cause).toBeUndefined();
  });
});
