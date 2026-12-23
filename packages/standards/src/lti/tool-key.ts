import {
  createLocalJWKSet,
  exportJWK,
  importJWK,
  importSPKI,
  type JWK,
  type JWTVerifyGetKey,
} from 'jose';

/** Only the public fields, so nothing secret can be stored even if it was pasted. */
export type ToolPublicJwk =
  | { kty: 'RSA'; n: string; e: string; kid?: string; alg?: string }
  | { kty: 'EC'; crv: 'P-256' | 'P-384'; x: string; y: string; kid?: string; alg?: string };

export type ToolKeyRefusal = 'private_key' | 'too_weak' | 'unsupported' | 'unreadable';
export type ToolKeyResult =
  { ok: true; jwk: ToolPublicJwk } | { ok: false; reason: ToolKeyRefusal };

const PRIVATE_FIELDS = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'k', 'oth'];
const MIN_RSA_BITS = 2048;
const CURVES = new Set(['P-256', 'P-384']);
const ALG_OF_CURVE: Record<string, string> = { 'P-256': 'ES256', 'P-384': 'ES384' };
const RSA_ALGS = new Set(['RS256', 'RS384', 'RS512', 'PS256']);
// 65537. A small exponent such as 1 would make any signature check pass.
const RSA_EXPONENT = 'AQAB';

// An `alg` that does not fit the key would make the key set never match; it is dropped.
const optional = (jwk: JWK, fits: (alg: string) => boolean) => ({
  ...(typeof jwk.kid === 'string' && jwk.kid !== '' && { kid: jwk.kid }),
  ...(typeof jwk.alg === 'string' && fits(jwk.alg) && { alg: jwk.alg }),
});

// Leading zero bytes add length but no strength.
const modulusBits = (n: string): number => {
  const bytes = Buffer.from(n, 'base64url');
  const first = bytes.findIndex((byte) => byte !== 0);
  return first < 0 ? 0 : (bytes.length - first) * 8 - Math.clz32(bytes[first]) + 24;
};

function rsaPart({ n, e, ...rest }: JWK): ToolKeyResult {
  if (typeof n !== 'string' || typeof e !== 'string') {
    return { ok: false, reason: 'unsupported' };
  }
  if (modulusBits(n) < MIN_RSA_BITS || e !== RSA_EXPONENT) {
    return { ok: false, reason: 'too_weak' };
  }
  return { ok: true, jwk: { kty: 'RSA', n, e, ...optional(rest, (alg) => RSA_ALGS.has(alg)) } };
}

function ecPart({ crv, x, y, ...rest }: JWK): ToolKeyResult {
  if (!crv || !CURVES.has(crv) || typeof x !== 'string' || typeof y !== 'string') {
    return { ok: false, reason: 'unsupported' };
  }
  const fits = (alg: string) => alg === ALG_OF_CURVE[crv];
  return {
    ok: true,
    jwk: { kty: 'EC', crv: crv as 'P-256' | 'P-384', x, y, ...optional(rest, fits) },
  };
}

function publicPart(jwk: JWK): ToolKeyResult {
  if (PRIVATE_FIELDS.some((field) => field in jwk)) {
    return { ok: false, reason: 'private_key' };
  }
  if (jwk.kty === 'RSA') {
    return rsaPart(jwk);
  }
  return jwk.kty === 'EC' ? ecPart(jwk) : { ok: false, reason: 'unsupported' };
}

async function fromPem(pem: string): Promise<JWK | undefined> {
  for (const alg of ['RS256', 'ES256', 'ES384']) {
    const key = await importSPKI(pem, alg, { extractable: true }).catch(() => undefined);
    if (key) {
      return exportJWK(key);
    }
  }
  return undefined;
}

function fromJson(text: string): JWK | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as JWK)
      : undefined;
  } catch {
    return undefined;
  }
}

// The key must also import: a JWK with the right fields can still hold a point off the curve.
async function importable(jwk: ToolPublicJwk): Promise<boolean> {
  const alg = jwk.kty === 'RSA' ? 'RS256' : ALG_OF_CURVE[jwk.crv];
  const key = await importJWK({ ...jwk, alg }, alg).catch(() => undefined);
  return key !== undefined;
}

/** Reads a tool's public key pasted by an admin, as PEM (SPKI) or a JWK. */
export async function readToolPublicKey(pasted: string): Promise<ToolKeyResult> {
  const text = pasted.trim();
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) {
    return { ok: false, reason: 'private_key' };
  }
  const jwk = text.startsWith('{') ? fromJson(text) : await fromPem(text);
  if (!jwk) {
    return { ok: false, reason: 'unreadable' };
  }
  const result = publicPart(jwk);
  if (result.ok && !(await importable(result.jwk))) {
    return { ok: false, reason: 'unreadable' };
  }
  return result;
}

/**
 * The key set an assertion is checked against when the admin pasted the tool's key. There is
 * one key, so the header's `kid` is not matched: a pasted key often has none.
 */
export function pastedKeySet(jwk: ToolPublicJwk): JWTVerifyGetKey {
  const { kid: _kid, ...key } = jwk;
  const keys = createLocalJWKSet({ keys: [key] });
  return (header, token) => keys({ ...header, kid: undefined }, token);
}
