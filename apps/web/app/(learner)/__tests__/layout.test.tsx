import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { loadBrand } from '../../_api/brand';
import { resetNavigation } from '../../../test/next-navigation';
import { renderInTheme } from '../../../test/render';
import { keptSignInWays } from '../../_auth/kept-sign-in-ways';
import { loadLearner } from '../_guard/who';
import { currentTheme } from '../_themes';
import LearnerLayout from '../layout';

vi.mock('../_guard/who', () => ({ loadLearner: vi.fn() }));
vi.mock('../_home/coach', () => ({ loadCoach: vi.fn() }));
vi.mock('../../_auth/kept-sign-in-ways', () => ({ keptSignInWays: vi.fn() }));
vi.mock('../_guard/account', () => ({ loadAccount: vi.fn() }));
vi.mock('../../_api/brand', () => ({
  loadBrand: vi.fn(() => Promise.resolve({ look: null, logo: null, background: null })),
}));
vi.mock('../_themes/studio/room.webp', () => ({ default: { src: '/media/room.0a1b2c.webp' } }));
vi.mock(
  'next/navigation',
  async () => (await import('../../../test/next-navigation')).navigationMock,
);

afterEach(() => {
  cleanup();
  // Only the pictures asked for early: the styles in the head are needed by the next test.
  document.head.querySelectorAll('link').forEach((link) => link.remove());
});

it.each([
  ['of the theme', null],
  ['of the organisation', '/learner-api/me/background?v=1'],
])('asks for the picture %s before it knows who is here', async (_whose, background) => {
  vi.mocked(loadBrand).mockResolvedValue({ look: null, logo: null, background });
  vi.mocked(loadLearner).mockReturnValue(new Promise(() => undefined));
  void LearnerLayout({ children: null });
  await vi.waitFor(() => {
    const asked = [...document.head.querySelectorAll('link[rel="preload"][as="image"]')];
    expect(asked.map((link) => link.getAttribute('href'))).toEqual([
      background ?? currentTheme().picture,
    ]);
  });
});

it('gives a signed-out learner the sign-in page, and comes back to the page they wanted', async () => {
  resetNavigation('/courses/abc');
  const google = { alias: 'google', label: 'Google' };
  vi.mocked(loadLearner).mockResolvedValue({ kind: 'signed_out' });
  vi.mocked(keptSignInWays).mockResolvedValue({
    kind: 'known',
    password: true,
    providers: [google],
  });
  const page = await LearnerLayout({ children: 'A course' });
  await act(async () => {
    renderInTheme(page);
  });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sign in to keep learning');
  expect(screen.queryByText('A course')).toBeNull();
  for (const name of ['Continue', 'Google']) {
    const { form } = screen.getByRole<HTMLButtonElement>('button', { name });
    expect(new FormData(form!).get('returnTo')).toBe('/courses/abc');
  }
  // Setup is the admin's: a learner is sent to their administrator instead.
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByText(/ask your administrator/i)).toBeTruthy();
});

it('tells a learner that a code is coming where Keycloak emails one', async () => {
  resetNavigation('/courses/abc');
  vi.mocked(loadLearner).mockResolvedValue({ kind: 'signed_out' });
  vi.mocked(keptSignInWays).mockResolvedValue({
    kind: 'known',
    password: true,
    emailCode: true,
    providers: [],
  });
  const page = await LearnerLayout({ children: 'A course' });
  await act(async () => {
    renderInTheme(page);
  });
  expect(screen.getByRole('button', { name: 'Send code' })).toBeTruthy();
  expect(screen.getByLabelText(/we’ll send a code/)).toBeTruthy();
});
