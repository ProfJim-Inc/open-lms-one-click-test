import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { TwoStepNotice } from '../TwoStepNotice';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const text = () => screen.getByText(/You have admin sections waiting/).parentElement?.textContent;

beforeEach(() => resetNavigation('/admin/people'));
afterEach(cleanup);

describe('the waiting notice for a school or company account', () => {
  it('says that someone checks their one-time code first', () => {
    renderInTheme(<TwoStepNotice signInPath="/auth/sign-in" account="school" />);
    expect(text()).toBe(
      'You have admin sections waiting. You signed in through your school or company, so someone has to check your one-time code first. Ask whoever runs sign-in here. If they already have, sign out, then sign in again with a new code.',
    );
  });

  it('offers no button, because sign-in would ask them for no code', () => {
    renderInTheme(<TwoStepNotice signInPath="/auth/sign-in" account="school" />);
    expect(screen.queryByRole('button', { name: 'Enter code' })).toBeNull();
  });

  it('is still drawn while sign-in is not wired, as it sends nobody there', () => {
    renderInTheme(<TwoStepNotice signInPath={null} account="school" />);
    expect(text()).toMatch(/someone has to check your one-time code first/);
  });

  it('keeps the button for a local account', () => {
    renderInTheme(<TwoStepNotice signInPath="/auth/sign-in" account="local" />);
    expect(screen.getByRole('button', { name: 'Enter code' })).toBeTruthy();
  });
});
