import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../test/me';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe } from '../../../_api/me';
import { keptSignInWays } from '../../../_auth/kept-sign-in-ways';
import type { SignInWays } from '../../../_auth/sign-in-ways';
import SignUpPage from '../../sign-up/page';
import { signInPage, stateScreen } from '../state-screen';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_auth/kept-sign-in-ways', () => ({ keptSignInWays: vi.fn() }));

const GOOGLE = { alias: 'google', label: 'Google' };
const COMPANY = { alias: 'okta-main', label: 'Company SSO' };

async function openSignIn(ways: SignInWays) {
  vi.mocked(keptSignInWays).mockResolvedValue(ways);
  await act(async () => {
    renderInTheme(stateScreen({ kind: 'signed_out', requestId: null }));
  });
}

/** What this button sends, and how: only a GET puts it in the address. */
function pressed(name: string, method = 'get'): URL {
  const button = screen.getByRole<HTMLButtonElement>('button', { name });
  const form = button.form as HTMLFormElement;
  const sent = new URL(form.getAttribute('action') ?? '', 'http://lms.test');
  new FormData(form, button).forEach((value, key) => sent.searchParams.set(key, String(value)));
  expect(form.method).toBe(method);
  return sent;
}

beforeEach(() => resetNavigation('/admin/people'));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("an install's own words", () => {
  const known: SignInWays = { kind: 'known', password: true, providers: [] };
  const page = () => screen.getByRole('main').textContent;

  it.each([false, true])('take the place of the usual ones (learner: %s)', async (learner) => {
    vi.stubEnv('LMS_SIGN_IN_TITLE', ' Welcome to <b>North</b> ');
    vi.stubEnv('LMS_SIGN_IN_TEXT', 'Training for our stores');
    vi.mocked(keptSignInWays).mockResolvedValue(known);
    await act(async () => {
      renderInTheme(signInPage(learner));
    });
    expect(page()).toContain('Welcome to <b>North</b>');
    expect(page()).toContain('Training for our stores');
    expect(page()).not.toMatch(/learning that sticks|keep learning|in one place/);
  });

  it('can be only one of the two', async () => {
    vi.stubEnv('LMS_SIGN_IN_TITLE', '  ');
    vi.stubEnv('LMS_SIGN_IN_TEXT', 'Training for our stores');
    await openSignIn(known);
    expect(page()).toContain('learning that sticks');
    expect(page()).toContain('Training for our stores');
  });
});

describe('the admin sign-in page', () => {
  it('sends the email on, and comes back to the page the person wanted', async () => {
    await openSignIn({ kind: 'known', password: true, providers: [] });
    screen.getByLabelText<HTMLInputElement>('Work email').value = 'asha@example.com';
    const sent = pressed('Continue', 'post');
    expect(sent.pathname).toBe('/auth/sign-in');
    expect(Object.fromEntries(sent.searchParams)).toEqual({
      returnTo: '/admin/people',
      email: 'asha@example.com',
    });
  });

  it('goes straight to Google or the company sign-in, and leaves a typed email out', async () => {
    await openSignIn({ kind: 'known', password: true, providers: [GOOGLE, COMPANY] });
    screen.getByLabelText<HTMLInputElement>('Work email').value = 'asha@example.com';
    const returnTo = '/admin/people';
    expect(Object.fromEntries(pressed('Google').searchParams)).toEqual({
      returnTo,
      provider: 'google',
    });
    expect(Object.fromEntries(pressed('SSO').searchParams)).toEqual({
      returnTo,
      provider: 'okta-main',
    });
  });

  it('says that it sends a code where Keycloak emails one', async () => {
    await openSignIn({ kind: 'known', password: true, emailCode: true, providers: [GOOGLE] });
    const email = screen.getByLabelText<HTMLInputElement>(
      'Enter your email and we’ll send a code.',
    );
    email.value = 'asha@example.com';
    expect(pressed('Send code', 'post').searchParams.get('email')).toBe('asha@example.com');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('shows the email field while Keycloak has not answered', () => {
    vi.mocked(keptSignInWays).mockReturnValue(new Promise(() => undefined));
    renderInTheme(stateScreen({ kind: 'signed_out', requestId: null }));
    expect(screen.getByLabelText('Work email')).toBeTruthy();
    expect(pressed('Continue', 'post').pathname).toBe('/auth/sign-in');
  });

  it('names each company sign-in when there is more than one', async () => {
    const second = { alias: 'entra', label: 'North School' };
    await openSignIn({ kind: 'known', password: true, providers: [COMPANY, second] });
    expect(pressed('Company SSO').searchParams.get('provider')).toBe('okta-main');
    expect(pressed('North School').searchParams.get('provider')).toBe('entra');
  });

  it.each<SignInWays>([{ kind: 'known', password: true, providers: [] }, { kind: 'unknown' }])(
    'offers no other way to sign in that is not there: %j',
    async (ways) => {
      await openSignIn(ways);
      expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
        'Continue',
      ]);
      expect(screen.queryByText('or')).toBeNull();
      // An empty form would still take up room in the card.
      expect(document.querySelectorAll('form')).toHaveLength(1);
    },
  );
});

describe('the logo on the sign-in page', () => {
  it('shows the one for light pages, and leads to sign-up', async () => {
    vi.stubEnv('LMS_NAME', 'Example Academy');
    vi.stubEnv('LMS_LOGO', 'https://cdn.example.org/white.svg');
    vi.stubEnv('LMS_LOGO_ON_LIGHT', 'https://cdn.example.org/logo.svg');
    await openSignIn({ kind: 'unknown' });
    const logo = screen.getByRole('img', { name: 'Example Academy' });
    expect(logo.getAttribute('src')).toBe('https://cdn.example.org/logo.svg');
    expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe(
      '/admin/sign-up',
    );
  });

  it('writes the name out when the only logo is for dark pages', async () => {
    vi.stubEnv('LMS_NAME', 'Example Academy');
    vi.stubEnv('LMS_LOGO', 'https://cdn.example.org/white.svg');
    await openSignIn({ kind: 'unknown' });
    expect(screen.getByText('Example Academy')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('the sign-up page', () => {
  it('leads the first admin through sign-in to setup', async () => {
    vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
    renderInTheme(await SignUpPage());
    const sent = pressed('Start setup');
    expect([sent.pathname, sent.searchParams.get('returnTo')]).toEqual([
      '/auth/sign-in',
      '/admin/setup',
    ]);
    expect(screen.getByText(/Ask your administrator for an invite/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/admin');
  });

  it('is not for a person who is signed in', async () => {
    vi.mocked(loadMe).mockResolvedValue(signedInAs('admin'));
    await expect(SignUpPage()).rejects.toThrow('NEXT_REDIRECT /admin');
  });
});
