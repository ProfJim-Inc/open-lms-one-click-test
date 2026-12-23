// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSignInWays, waysOn } from '../sign-in-ways';

const PASSWORD = '<input id="password" name="password" value="" type="password"/>';
/** A provider's button as Keycloak 26 draws it. */
const button = (alias: string, inside: string): string => `
  <a data-once-link id="social-${alias}" class="pf-v5-c-button"
     type="button" href="/realms/lms/broker/${alias}/login?client_id=lms-web&amp;tab_id=x">
    ${inside}
  </a>`;
const GOOGLE = button('google', '<img src="g.svg" alt=""><span>Sign in with Google</span>');
const page = (...parts: string[]) =>
  `<html><a href="/realms/lms/login-actions/reset-credentials">Forgot Password?</a>${parts.join('')}</html>`;

describe('reading what a sign-in page offers', () => {
  it('finds the password and each provider, in the order of the page', () => {
    const work = button('work-sso', '<span>Sign in with Work</span>');
    expect(waysOn(page(PASSWORD, GOOGLE, work))).toEqual({
      kind: 'known',
      password: true,
      providers: [
        { alias: 'google', label: 'Sign in with Google' },
        { alias: 'work-sso', label: 'Sign in with Work' },
      ],
    });
  });

  it('finds only the password when no provider is on', () => {
    expect(waysOn(page(PASSWORD))).toEqual({ kind: 'known', password: true, providers: [] });
  });

  it('sees that a code is emailed, and that the password is still there on request', () => {
    const code = '<form id="lms-email-code" class="f"><input name="email"></form>';
    const other =
      '<form><button class="b" name="usePassword" id="x">Use your password</button></form>';
    expect(waysOn(page(code, other, GOOGLE))).toEqual({
      kind: 'known',
      password: true,
      emailCode: true,
      providers: [{ alias: 'google', label: 'Sign in with Google' }],
    });
  });

  it('finds only the provider when the password is off', () => {
    expect(waysOn(page(GOOGLE))).toMatchObject({ password: false, providers: [{}] });
  });

  it.each([
    ['M&uuml;ller', 'M&uuml;ller'],
    ['Müller &amp; Söhne &quot;SSO&quot;', 'Müller & Söhne "SSO"'],
    ['O&#39;Neil &#x26; Co', "O'Neil & Co"],
    ['&amp;lt;b&amp;gt;', '&lt;b&gt;'],
    ['&#99999999;', '&#99999999;'],
  ])('reads the name %s', (html, label) => {
    expect(waysOn(page(button('work', html)))).toMatchObject({ providers: [{ label }] });
  });

  it('falls back to the short name for a button with a picture only', () => {
    expect(waysOn(page(button('work', '<img src="w.svg">')))).toMatchObject({
      providers: [{ alias: 'work', label: 'work' }],
    });
  });

  it('counts a provider that is linked twice once', () => {
    expect(waysOn(page(GOOGLE, GOOGLE))).toMatchObject({ providers: [{ alias: 'google' }] });
  });

  it('does not claim to know a page it cannot read', () => {
    expect(waysOn('<div id="root"></div>')).toEqual({ kind: 'unknown' });
  });
});

describe('asking for the sign-in page', () => {
  const ask = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', ask);
    vi.stubEnv('OIDC_ISSUER', 'https://auth.example.org/realms/lms');
    vi.stubEnv('OIDC_INTERNAL_ISSUER', 'http://keycloak:8080/realms/lms');
    vi.stubEnv('LMS_WEB_URL', 'https://lms.example.org');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    ask.mockReset();
  });

  it('asks the private address, as the LMS itself, and follows nothing', async () => {
    ask.mockResolvedValue(new Response(page(PASSWORD, GOOGLE)));
    expect(await fetchSignInWays()).toMatchObject({ kind: 'known', password: true });
    const [address, options] = ask.mock.calls[0] ?? [];
    const url = new URL(String(address));
    expect(url.origin + url.pathname).toBe(
      'http://keycloak:8080/realms/lms/protocol/openid-connect/auth',
    );
    expect(url.searchParams.get('client_id')).toBe('lms-web');
    expect(options).toMatchObject({ redirect: 'manual', cache: 'no-store' });
    expect(options?.headers).toBeUndefined();
  });

  it('names the provider when everyone is sent straight to it', async () => {
    const location = 'https://auth.example.org/realms/lms/broker/work-sso/login?session_code=x';
    ask.mockResolvedValue(new Response(null, { status: 303, headers: { location } }));
    expect(await fetchSignInWays()).toEqual({
      kind: 'known',
      password: false,
      providers: [{ alias: 'work-sso', label: null }],
    });
  });

  it.each([
    ['an error page', () => Promise.resolve(new Response(page(PASSWORD), { status: 400 }))],
    [
      'a redirect elsewhere',
      () => Promise.resolve(new Response(null, { status: 302, headers: { location: '/x' } })),
    ],
    ['no answer', () => Promise.reject(new TypeError('fetch failed'))],
  ])('does not know after %s', async (_name, answer) => {
    ask.mockImplementation(answer);
    expect(await fetchSignInWays()).toEqual({ kind: 'unknown' });
  });

  it('asks nothing when sign-in is not set up', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('OIDC_ISSUER', '');
    expect(await fetchSignInWays()).toEqual({ kind: 'unknown' });
    expect(ask).not.toHaveBeenCalled();
  });
});
