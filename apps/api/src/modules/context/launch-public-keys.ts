import { importJWK } from 'jose';
import { z } from 'zod';

type Env = Readonly<Record<string, string | undefined>>;

export const LAUNCH_ALG = 'ES256';
const PREVIOUS_VAR = 'CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS';

/**
 * The only fields /.well-known/jwks.json may carry. As a route's response shape it also drops
 * anything else, so a private field cannot be served even if one slips into the set.
 */
export const PublicLaunchKey = z.object({
  kty: z.literal('EC'),
  crv: z.literal('P-256'),
  x: z.string(),
  y: z.string(),
  kid: z.string(),
  alg: z.literal(LAUNCH_ALG),
  use: z.literal('sig'),
});
export type PublicLaunchKey = z.infer<typeof PublicLaunchKey>;
export const LaunchKeySet = z.object({ keys: z.array(PublicLaunchKey) });
export type LaunchKeySet = z.infer<typeof LaunchKeySet>;

// An entry as the key set served it. The key id is kept as written: packets signed with the key
// carry exactly that id.
const PreviousKey = PublicLaunchKey.extend({
  x: z.string().min(1),
  y: z.string().min(1),
  kid: z.string().regex(/\S/),
  alg: z.literal(LAUNCH_ALG).default(LAUNCH_ALG),
  use: z.literal('sig').default('sig'),
});

// Fixed reasons that name a key by its place in the list: a value pasted here by mistake can be
// a private key, and these lines are logged.
const refusal = (reason: string): Error => new Error(`${PREVIOUS_VAR}: ${reason}`);

function entriesOf(text: string): unknown[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  if (!Array.isArray(parsed)) {
    throw refusal('it must be a JSON array of public keys (JWK)');
  }
  return parsed as unknown[];
}

const holdsPrivatePart = (entry: unknown): boolean =>
  typeof entry === 'object' && entry !== null && 'd' in entry;

// A truncated or mistyped coordinate is still text, so the point is checked by importing it.
const isOnCurve = ({ kty, crv, x, y }: PublicLaunchKey): Promise<boolean> =>
  importJWK({ kty, crv, x, y }, LAUNCH_ALG).then(
    () => true,
    () => false,
  );

async function previousKeyOf(entry: unknown, place: number): Promise<PublicLaunchKey> {
  if (holdsPrivatePart(entry)) {
    throw refusal(`key ${place} is a private key; list public keys only`);
  }
  const parsed = PreviousKey.safeParse(entry);
  if (!parsed.success || !(await isOnCurve(parsed.data))) {
    throw refusal(`key ${place} is not a public ES256 (P-256) JWK with a kid`);
  }
  return parsed.data;
}

/**
 * The public keys of earlier signing keys, from `CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS`: a JSON
 * array of the entries /.well-known/jwks.json served for them. They are published so packets
 * those keys signed still verify while a key is rotated; nothing is signed with them.
 */
export async function previousLaunchKeys(env: Env): Promise<PublicLaunchKey[]> {
  const text = env[PREVIOUS_VAR]?.trim();
  if (!text) {
    return [];
  }
  return Promise.all(entriesOf(text).map((entry, index) => previousKeyOf(entry, index + 1)));
}

const samePoint = (a: PublicLaunchKey, b: PublicLaunchKey): boolean => a.x === b.x && a.y === b.y;

/**
 * What the key set serves: the key that signs, then the previous keys. A key id is published
 * once, and never for two different keys, so a verifier cannot pick the wrong key by its id.
 */
export function launchKeySet(
  current: PublicLaunchKey,
  previous: readonly PublicLaunchKey[],
): LaunchKeySet {
  const keys = [current];
  previous.forEach((key, index) => {
    const published = keys.find((other) => other.kid === key.kid);
    if (published && !samePoint(published, key)) {
      throw refusal(`key ${index + 1} reuses the key id of a different key`);
    }
    if (!published) {
      keys.push(key);
    }
  });
  return { keys };
}
