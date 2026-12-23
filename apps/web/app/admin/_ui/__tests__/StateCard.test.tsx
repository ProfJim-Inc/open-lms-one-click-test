import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import type { AdminState, AdminStateKind } from '../../_guard/decide';
import { ErrorCard } from '../ErrorCard';
import { StaleShellState } from '../StaleShellState';
import { StateCard, StateScreen } from '../StateCard';
import { takeStateFocus } from '../state-focus';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const NO_PATHS = { signInPath: null, signOutPath: null };
const PATHS = { signInPath: '/auth/sign-in', signOutPath: '/auth/sign-out' };
const state = (kind: AdminStateKind, requestId: string | null = null): AdminState => ({
  kind,
  requestId,
});
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const button = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => {
  resetNavigation('/admin/people');
  takeStateFocus();
});
afterEach(cleanup);

it('centers the message and its actions even when they wrap', () => {
  renderInTheme(<StateCard state={state('signed_out')} {...PATHS} />);
  const card = screen.getByRole('heading').parentElement!;
  const actions = screen.getByRole('button', { name: 'Sign in' }).closest('form')!.parentElement!;
  expect(getComputedStyle(card).justifyItems).toBe('center');
  expect(getComputedStyle(card).textAlign).toBe('center');
  expect(getComputedStyle(actions).justifyContent).toBe('center');
});

describe('each state says what happened in plain words', () => {
  it.each([
    ['signed_out', 'You are signed out'],
    ['not_registered', 'You are not on the list yet'],
    ['email_not_verified', 'Confirm your email address first'],
    ['deactivated', 'Your account is turned off'],
    ['no_admin_access', 'You do not have admin access'],
    ['admin_needs_code', 'Your role needs a one-time code'],
    ['school_admin_needs_code', 'Your role needs a one-time code'],
    ['auth_unavailable', 'The sign-in server is not answering'],
    ['unreachable', 'We could not reach the server'],
    ['error', 'Something went wrong'],
    ['not_configured', 'The admin area is not set up yet'],
  ] as const)('%s', (kind, title) => {
    renderInTheme(<StateCard state={state(kind)} {...NO_PATHS} />);
    expect(heading()).toBe(title);
  });
});

describe('next steps', () => {
  it('draws no sign-in button while sign-in is not wired', () => {
    renderInTheme(<StateCard state={state('signed_out')} {...NO_PATHS} />);
    expect(button('Sign in')).toBeNull();
  });

  it('sends a signed-out person to sign in, and back to the page they wanted', () => {
    renderInTheme(<StateCard state={state('signed_out')} {...PATHS} />);
    const form = button('Sign in')?.closest('form');
    const returnTo = form?.querySelector<HTMLInputElement>('input[name="returnTo"]')?.value;
    expect([form?.getAttribute('action'), returnTo]).toEqual(['/auth/sign-in', '/admin/people']);
  });

  it('keeps the filters in the address for after sign-in', () => {
    window.history.replaceState(null, '', '/admin/people?search=asha');
    renderInTheme(<StateCard state={state('signed_out')} {...PATHS} />);
    const form = button('Sign in')?.closest('form');
    if (form) {
      fireEvent.submit(form);
    }
    window.history.replaceState(null, '', '/');
    const returnTo = form?.querySelector<HTMLInputElement>('input[name="returnTo"]')?.value;
    expect(returnTo).toBe('/admin/people?search=asha');
  });

  it('draws no sign-out button while sign-out is not wired', () => {
    renderInTheme(<StateCard state={state('deactivated')} {...NO_PATHS} />);
    expect(button('Sign out')).toBeNull();
  });

  it.each(['deactivated', 'not_registered', 'email_not_verified', 'no_admin_access'] as const)(
    'lets a %s person sign out once sign-out is wired',
    (kind) => {
      renderInTheme(<StateCard state={state(kind)} {...PATHS} />);
      const form = button('Sign out')?.closest('form');
      expect([form?.getAttribute('action'), form?.method]).toEqual(['/auth/sign-out', 'post']);
      const returnTo = form?.querySelector<HTMLInputElement>('input[name="returnTo"]')?.value;
      expect(returnTo).toBe('/admin/people');
    },
  );

  it('points a person with no admin access to their learning', () => {
    renderInTheme(<StateCard state={state('no_admin_access')} {...NO_PATHS} />);
    const link = screen.getByRole('link', { name: 'Go to my learning' });
    expect(link.getAttribute('href')).toBe('/');
  });

  it('tells an administrator who just set up a one-time code how to get in', () => {
    renderInTheme(<StateCard state={state('no_admin_access')} {...PATHS} />);
    expect(screen.getByText(/Sign out, then sign in again with a new code/)).toBeTruthy();
    expect(button('Sign out')).toBeTruthy();
  });

  it.each([
    ['admin_needs_code', /turned on for your role yet\. Ask whoever runs sign-in/],
    ['school_admin_needs_code', /look at your device with you, then turn the code on/],
  ] as const)('tells an admin who can turn a one-time code on: %s', (kind, words) => {
    renderInTheme(<StateCard state={state(kind)} {...PATHS} />);
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByText(/sign out, then sign in again with a new code/i)).toBeTruthy();
    expect(button('Sign out')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to my learning' })).toBeTruthy();
  });

  it.each(['auth_unavailable', 'unreachable', 'error', 'email_not_verified'] as const)(
    'offers to try again after %s',
    (kind) => {
      renderInTheme(<StateCard state={state(kind)} {...NO_PATHS} />);
      fireEvent.click(button('Try again') as HTMLElement);
      expect(navigation.refresh).toHaveBeenCalledTimes(1);
    },
  );

  it('tells a screen reader when trying again changed nothing', () => {
    renderInTheme(<StateCard state={state('auth_unavailable')} {...NO_PATHS} />);
    expect(screen.getByRole('status').textContent).toBe('');
    fireEvent.click(button('Try again') as HTMLElement);
    expect(screen.getByRole('status').textContent).toBe('That did not work. You can try again.');
  });

  it('offers no retry to a signed-out person', () => {
    renderInTheme(<StateCard state={state('signed_out')} {...PATHS} />);
    expect(button('Try again')).toBeNull();
  });
});

describe('a missing setting', () => {
  it('says the server is missing a setting and shows the reference for whoever runs it', () => {
    renderInTheme(<StateCard state={state('not_configured', 'config-1a2b3c4d')} {...NO_PATHS} />);
    expect(screen.getByText(/missing a setting/)).toBeTruthy();
    expect(screen.getByText('config-1a2b3c4d')).toBeTruthy();
  });

  it('offers no retry, because trying again cannot change a setting', () => {
    renderInTheme(<StateCard state={state('not_configured', 'config-1a2b3c4d')} {...NO_PATHS} />);
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });
});

describe('the generic error', () => {
  it('shows the request id so support can find the log line', () => {
    renderInTheme(<StateCard state={state('error', 'req-42')} {...NO_PATHS} />);
    expect(screen.getByText('req-42')).toBeTruthy();
    expect(button('Copy reference')).toBeTruthy();
  });

  it('shows no reference box when there is no request id', () => {
    renderInTheme(<StateCard state={state('error')} {...NO_PATHS} />);
    expect(button('Copy reference')).toBeNull();
  });
});

describe('where a state is drawn', () => {
  it('is its own page, with a main landmark, when there is no shell', () => {
    renderInTheme(<StateScreen state={state('signed_out')} {...NO_PATHS} />);
    expect(screen.getByRole('main').contains(screen.getByRole('heading', { level: 1 }))).toBe(true);
  });

  it('adds no second main landmark inside the shell', () => {
    renderInTheme(<StaleShellState state={state('signed_out')} {...NO_PATHS} />);
    expect(screen.queryByRole('main')).toBeNull();
  });

  it('takes focus when it replaces a shell that was on screen', () => {
    renderInTheme(<StaleShellState state={state('signed_out')} {...NO_PATHS} />);
    cleanup();
    renderInTheme(<StateScreen state={state('signed_out')} {...NO_PATHS} />);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('shows a focus ring on the page it focused when the keyboard is in use', () => {
    renderInTheme(<StateScreen state={state('signed_out')} {...NO_PATHS} />);
    const css = [...document.querySelectorAll('style')].map((tag) => tag.textContent).join('');
    const own = screen
      .getByRole('main')
      .className.split(' ')
      .find((name) => css.includes(`.${name}:focus-visible`));
    expect(own).toBeDefined();
    expect(css).toMatch(new RegExp(`\\.${own}:focus-visible\\{outline:\\d+px solid`));
  });

  it('leaves focus alone on a fresh page load', () => {
    renderInTheme(<StateScreen state={state('signed_out')} {...NO_PATHS} />);
    expect(document.activeElement).toBe(document.body);
  });

  it('asks for the whole frame again when found under an older shell', () => {
    renderInTheme(<StaleShellState state={state('deactivated')} {...NO_PATHS} />);
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });
});

describe('an unexpected failure while drawing a page', () => {
  const failure = Object.assign(new Error('SECRET stack detail'), { digest: '1234567890' });

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the reference, never the error text', () => {
    renderInTheme(<ErrorCard error={failure} retry={() => undefined} />);
    expect(screen.getByText('1234567890')).toBeTruthy();
    expect(screen.queryByText(/SECRET/)).toBeNull();
  });

  it('retries the page when asked', () => {
    const retry = vi.fn();
    renderInTheme(<ErrorCard error={failure} retry={retry} />);
    fireEvent.click(button('Try again') as HTMLElement);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('copes with a thrown value that is not an error', () => {
    renderInTheme(<ErrorCard error="boom" retry={() => undefined} />);
    expect(heading()).toBe('Something went wrong');
  });
});
