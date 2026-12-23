import 'server-only';

type Env = Readonly<Record<string, string | undefined>>;

const SCIM_PATH = /\/scim\/v2\/?$/;

function publicAddress(value: string): URL | null {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url === null || !/^https?:$/.test(url.protocol)) {
    return null;
  }
  // An address with a secret in it is never put on a page.
  const plain = !url.username && !url.password && !url.search && !url.hash;
  return plain && SCIM_PATH.test(url.pathname) ? url : null;
}

/**
 * Where a directory sends its changes: `SCIM_BASE_URL`, the same setting the API reads (see
 * docs/scim.md). The web server reaches the API at a private address a directory cannot use, so
 * without the setting the address is not known here and null is given.
 */
export function scimAddress(env: Env = process.env): string | null {
  const url = publicAddress(env.SCIM_BASE_URL?.trim() ?? '');
  return url === null ? null : url.href.replace(/\/$/, '');
}
