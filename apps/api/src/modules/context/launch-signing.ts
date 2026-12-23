import { ContextPacket, MAX_PACKET_LIFETIME_MS } from '@open-lms/contracts';
import { SignJWT } from 'jose';
import { LAUNCH_ALG, type LaunchKey } from './launch-keys.js';

export const LAUNCH_TOKEN_TYPE = 'lms-context+jwt';
const MAX_LIFETIME_S = MAX_PACKET_LIFETIME_MS / 1000;

export interface LaunchToSign {
  packet: ContextPacket;
  /** The origin of the launch URL; the verifier compares it with its own. */
  audience: string;
  /** The id the far end knows: the coach's or the roleplay's own id. */
  target: string;
  now: Date;
}

interface Claims {
  ctx: ContextPacket;
  audience: string;
  target: string;
  iat: number;
  exp: number;
}

const seconds = (ms: number): number => Math.floor(ms / 1000);

const isOrigin = (value: string): boolean => URL.canParse(value) && new URL(value).origin === value;

// Fixed reasons only: a message can end up in logs, and the packet holds learner data.
const REFUSALS: readonly { refuses: (claims: Claims) => boolean; reason: string }[] = [
  { refuses: (c) => !isOrigin(c.audience), reason: 'the audience must be a bare origin' },
  { refuses: (c) => c.target === '', reason: 'the target must name the coach or agent' },
  { refuses: (c) => c.exp <= c.iat, reason: 'the packet has expired' },
  { refuses: (c) => c.exp - c.iat > MAX_LIFETIME_S, reason: 'a launch lasts 15 minutes at most' },
];

function claimsOf(input: LaunchToSign): Claims {
  const parsed = ContextPacket.safeParse(input.packet);
  if (!parsed.success) {
    throw new Error('the packet does not fit the ContextPacket contract');
  }
  const { audience, target, now } = input;
  // The token never outlives the packet it carries.
  const exp = seconds(Date.parse(parsed.data.expiresAt));
  const claims = { ctx: parsed.data, audience, target, iat: seconds(now.getTime()), exp };
  const refusal = REFUSALS.find((rule) => rule.refuses(claims));
  if (refusal) {
    throw new Error(`Cannot sign this launch: ${refusal.reason}`);
  }
  return claims;
}

/**
 * Signs one launch's packet for the item it opens, as the launch contract describes: ES256, with
 * `jti` taken from the packet's `attemptId` so the two cannot differ.
 */
export async function signLaunchPacket(key: LaunchKey, input: LaunchToSign): Promise<string> {
  const { ctx, audience, target, iat, exp } = claimsOf(input);
  return new SignJWT({ tgt: target, ctx })
    .setProtectedHeader({ alg: LAUNCH_ALG, kid: key.keyId, typ: LAUNCH_TOKEN_TYPE })
    .setIssuer(key.issuer)
    .setAudience(audience)
    .setJti(ctx.attemptId)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(key.privateKey);
}
