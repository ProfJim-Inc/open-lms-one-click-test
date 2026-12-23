type Env = Record<string, string | undefined>;

/** The address the directory can reach when the API sits behind a reverse proxy. */
export function scimBaseUrl(env: Env): string | undefined {
  const value = env.SCIM_BASE_URL?.trim();
  if (!value) {
    return undefined;
  }
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (
    !url ||
    !/^https?:\/\/[^/]/i.test(value) ||
    /[?#\\\s]/.test(value) ||
    url.username ||
    url.password ||
    !/\/scim\/v2\/?$/.test(url.pathname)
  ) {
    // Startup errors are logged. The supplied address may contain a secret.
    throw new Error(
      'SCIM_BASE_URL must be an HTTP(S) address ending in /scim/v2 without credentials, query or fragment',
    );
  }
  return url.href.replace(/\/$/, '');
}
