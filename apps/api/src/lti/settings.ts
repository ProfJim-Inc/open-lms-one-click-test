import { THIS_MACHINE } from '../modules/context/launch-keys.js';

type Env = Readonly<Record<string, string | undefined>>;

export interface LtiSettings {
  /** The LMS's public address: the issuer tools know it by, and the base of every LTI URL. */
  publicUrl: string;
  /** Encrypts platform private keys at rest; the previous one only still opens old keys. */
  keyEncryptionKeys: { current: Buffer; previous?: Buffer };
  /** Plain http tool addresses, for a tool on the same machine while developing. */
  allowHttpTools: boolean;
  /** Origins that may show the launch page in a frame: the web app's. */
  frameAncestors: string[];
}

export type LtiSettingsResult =
  { ok: true; settings: LtiSettings } | { ok: false; problem: string };

const KEY_BYTES = 32;

function publicUrlOf(value: string | undefined): string | undefined {
  const url = value && URL.canParse(value) ? new URL(value) : undefined;
  const plain = url && !url.username && !url.password && !url.search && !url.hash;
  return plain && /^https?:$/.test(url.protocol) ? url.href.replace(/\/$/, '') : undefined;
}

function keyOf(value: string | undefined): Buffer | undefined {
  const bytes = value ? Buffer.from(value, 'base64') : undefined;
  return bytes?.length === KEY_BYTES && bytes.toString('base64') === value ? bytes : undefined;
}

function originsOf(value: string | undefined, fallback: string): string[] | undefined {
  const given = (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const origins = given.length > 0 ? given : [new URL(fallback).origin];
  const fine = origins.every((origin) => URL.canParse(origin) && new URL(origin).origin === origin);
  return fine ? origins : undefined;
}

/**
 * LTI is off until the install says where it is and gives a key to encrypt platform keys with.
 * The problems name the setting, never its value: a key in a log is a key given away.
 */
export function ltiSettings(env: Env): LtiSettingsResult {
  const publicUrl = publicUrlOf(env.LMS_PUBLIC_URL);
  if (!publicUrl) {
    return { ok: false, problem: 'LMS_PUBLIC_URL must be the http(s) address of the LMS' };
  }
  // The launch cookie is Secure, which browsers keep over plain http on this machine only.
  if (!publicUrl.startsWith('https:') && !THIS_MACHINE.has(new URL(publicUrl).hostname)) {
    return { ok: false, problem: 'LMS_PUBLIC_URL must be https, unless it is localhost' };
  }
  const current = keyOf(env.LTI_KEY_ENCRYPTION_KEY);
  if (!current) {
    return { ok: false, problem: 'LTI_KEY_ENCRYPTION_KEY must be 32 random bytes in base64' };
  }
  const previous = keyOf(env.LTI_KEY_ENCRYPTION_KEY_PREVIOUS);
  if (env.LTI_KEY_ENCRYPTION_KEY_PREVIOUS && !previous) {
    return { ok: false, problem: 'LTI_KEY_ENCRYPTION_KEY_PREVIOUS must be 32 bytes in base64' };
  }
  const frameAncestors = originsOf(env.LTI_FRAME_ANCESTORS, publicUrl);
  if (!frameAncestors) {
    return { ok: false, problem: 'LTI_FRAME_ANCESTORS must be origins separated by commas' };
  }
  return {
    ok: true,
    settings: {
      publicUrl,
      keyEncryptionKeys: previous ? { current, previous } : { current },
      allowHttpTools: env.LTI_ALLOW_HTTP_TOOLS === 'true',
      frameAncestors,
    },
  };
}
