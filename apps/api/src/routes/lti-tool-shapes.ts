import {
  type LtiTool,
  type LtiToolChange,
  type LtiToolInput,
  type LtiPlatformKey,
} from '@open-lms/contracts';
import { type LtiToolRow, type LtiToolValues, type PlatformKeyRow } from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { ApiError } from '../errors.js';
import { type LtiSettings } from '../lti/settings.js';

const KEY_PROBLEMS: Record<lti.ToolKeyRefusal, string> = {
  private_key: 'This is a private key. Paste the public key only; keep the private key secret.',
  too_weak: 'Use an RSA key of at least 2048 bits, or an EC key on P-256 or P-384',
  unsupported: 'Use an RSA key, or an EC key on P-256 or P-384',
  unreadable: 'Paste a public key as PEM or as a JWK',
};

const invalid = (path: string, message: string) =>
  new ApiError('validation_failed', 'The tool could not be saved', [{ path, message }]);

type Addresses = Pick<LtiToolInput, 'loginUrl' | 'redirectUris' | 'targetLinkUri'> & {
  'key.url'?: string;
};

// Launches carry an id_token and tokens a bearer secret: in the clear, anyone on the way has them.
function checkHttps(addresses: Partial<Addresses>, settings: LtiSettings): void {
  if (settings.allowHttpTools) {
    return;
  }
  const listed = (value: string | string[] | undefined): string[] => [value ?? []].flat();
  const all = Object.entries(addresses).flatMap(([field, value]) =>
    listed(value).map((url) => [field, url] as const),
  );
  const plain = all.find(([, url]) => !url.startsWith('https:'));
  if (plain) {
    throw invalid(plain[0], 'Use an https address');
  }
}

async function keyColumns(key: LtiToolInput['key']) {
  if (key.kind === 'jwks_url') {
    return { jwksUrl: key.url, publicJwk: null };
  }
  const read = await lti.readToolPublicKey(key.key);
  if (!read.ok) {
    throw invalid('key.key', KEY_PROBLEMS[read.reason]);
  }
  return { jwksUrl: null, publicJwk: read.jwk as unknown as Record<string, string> };
}

/** The columns a registration or change sets, with every address and key checked. */
export async function toToolValues(
  input: LtiToolChange,
  settings: LtiSettings,
): Promise<Partial<LtiToolValues>> {
  const { key, ...rest } = input;
  checkHttps(
    {
      loginUrl: rest.loginUrl,
      redirectUris: rest.redirectUris,
      targetLinkUri: rest.targetLinkUri,
      'key.url': key?.kind === 'jwks_url' ? key.url : undefined,
    },
    settings,
  );
  return { ...rest, ...(key ? await keyColumns(key) : {}) };
}

export function toLtiTool(row: LtiToolRow, settings: LtiSettings): LtiTool {
  const { publicUrl } = settings;
  return {
    id: row.id,
    name: row.name,
    loginUrl: row.loginUrl,
    redirectUris: row.redirectUris,
    targetLinkUri: row.targetLinkUri,
    key: row.publicJwk
      ? { kind: 'public_key', key: row.publicJwk }
      : { kind: 'jwks_url', url: row.jwksUrl as string },
    custom: row.custom,
    allowedFields: row.allowedFields,
    platform: {
      issuer: publicUrl,
      clientId: row.clientId,
      deploymentId: row.deploymentId,
      authenticationUrl: `${publicUrl}/lti/auth`,
      tokenUrl: `${publicUrl}/lti/token`,
      jwksUrl: `${publicUrl}/lti/jwks`,
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toPlatformKey(row: PlatformKeyRow): LtiPlatformKey {
  return {
    kid: row.kid,
    createdAt: row.createdAt.toISOString(),
    signsFrom: row.signsFrom.toISOString(),
    signsUntil: row.signsUntil?.toISOString() ?? null,
    publishedUntil: row.publishedUntil?.toISOString() ?? null,
  };
}
