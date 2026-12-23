import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith, signedInAs } from '../../../../test/me';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe, type MeResult } from '../../../_api/me';
import TwoStepReturnPage, { generateMetadata } from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));

const HELD_BACK: MeResult = { kind: 'ok', me: { ...personWith(), adminNeedsCode: 'local' } };
const NEEDS_CODE = 'Your role needs a one-time code';
const answer = (result: MeResult) => vi.mocked(loadMe).mockResolvedValue(result);
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  resetNavigation('/admin/two-step');
  vi.mocked(loadMe).mockReset();
});
afterEach(cleanup);

describe('the page sign-in comes back to after the one-time code step', () => {
  it('takes a person who now has admin access to the admin home', async () => {
    answer(signedInAs('admin'));
    await expect(TwoStepReturnPage()).rejects.toThrow('NEXT_REDIRECT /admin');
  });

  it('never sends a person whose admin role is still held back to sign-in again', async () => {
    answer(HELD_BACK);
    renderInTheme(await TwoStepReturnPage());
    expect(navigation.redirect).not.toHaveBeenCalled();
    expect(heading()).toBe(NEEDS_CODE);
  });

  it('shows them the same next steps as before: their learning, and sign out', async () => {
    answer(HELD_BACK);
    renderInTheme(await TwoStepReturnPage());
    expect(screen.getByRole('link', { name: 'Go to my learning' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('asks a person who is signed out by now to sign in', async () => {
    answer({ kind: 'signed_out' });
    renderInTheme(await TwoStepReturnPage());
    expect(heading()).toContain('Run interactive learning that sticks');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('names the state in the browser tab', async () => {
    answer(HELD_BACK);
    expect((await generateMetadata()).title).toBe(`${NEEDS_CODE} · Open LMS admin`);
  });
});
