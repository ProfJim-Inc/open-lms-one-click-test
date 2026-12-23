import 'server-only';

/** What the web server needs to sign people in through Keycloak's `lms-web` client. */
export interface SignInSettings {
  /** The public address of the realm. The browser goes here to sign in. */
  issuer: string;
  /** Where this server reaches the same realm. Differs when Keycloak has a private address. */
  internalIssuer: string;
  /** This web app's public origin, which must be a redirect address of `lms-web`. */
  webUrl: string;
}

export const CLIENT_ID = 'lms-web';
export const CALLBACK_PATH = '/auth/callback';

const DEV_ISSUER = 'http://localhost:8080/realms/lms';
const DEV_WEB_URL = 'http://localhost:3000';

function httpUrl(value: string | undefined): URL | null {
  const text = value?.trim() ?? '';
  const url = URL.canParse(text) ? new URL(text) : null;
  return url !== null && /^https?:$/.test(url.protocol) ? url : null;
}

// Keycloak's own LMS_WEB_URL setting takes a bare host too, and Render supplies the address itself.
function webAddress(): URL | null {
  const { LMS_WEB_URL, RENDER_EXTERNAL_URL, NODE_ENV } = process.env;
  const value = LMS_WEB_URL?.trim() || RENDER_EXTERNAL_URL;
  if (!value) {
    return NODE_ENV === 'production' ? null : new URL(DEV_WEB_URL);
  }
  return httpUrl(value.includes('://') ? value : `https://${value}`);
}

// The same rule as issuerSetting in the API's config.ts.
function publicIssuer(): string | undefined {
  const { OIDC_ISSUER, OIDC_REALM, KEYCLOAK_PUBLIC_URL } = process.env;
  const base = KEYCLOAK_PUBLIC_URL?.trim().replace(/\/+$/, '');
  return (
    OIDC_ISSUER || (base ? `${base}/realms/${encodeURIComponent(OIDC_REALM || 'lms')}` : undefined)
  );
}

const withoutSlash = (url: URL): string => url.href.replace(/\/+$/, '');

/** The settings, or null when a required one is missing or not an http(s) address. */
export function signInSettings(): SignInSettings | null {
  const { OIDC_INTERNAL_ISSUER, NODE_ENV } = process.env;
  const issuer = httpUrl(publicIssuer() || (NODE_ENV === 'production' ? undefined : DEV_ISSUER));
  const web = webAddress();
  const internal = OIDC_INTERNAL_ISSUER ? httpUrl(OIDC_INTERNAL_ISSUER) : issuer;
  if (issuer === null || web === null || internal === null) {
    console.error(
      'Sign-in is off: set OIDC_ISSUER and LMS_WEB_URL to full http(s) addresses. OIDC_INTERNAL_ISSUER is optional, but must be one too.',
    );
    return null;
  }
  return {
    issuer: withoutSlash(issuer),
    internalIssuer: withoutSlash(internal),
    webUrl: web.origin,
  };
}

/** Browsers keep a Secure cookie off plain http, which a trial install on localhost uses. */
export const usesHttps = (): boolean => webAddress()?.protocol === 'https:';

/** The host people reach this LMS at. */
export const ownHost = (): string | null => webAddress()?.host ?? null;
