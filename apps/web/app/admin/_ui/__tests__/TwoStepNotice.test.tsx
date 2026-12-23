import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { TwoStepNotice } from '../TwoStepNotice';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const button = () => screen.getByRole('button', { name: 'Enter code' });
const returnTo = () =>
  button().closest('form')?.querySelector<HTMLInputElement>('input[name="returnTo"]');

beforeEach(() => resetNavigation('/admin/people'));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('the notice that admin sections are waiting for a one-time code', () => {
  it('says what is waiting and what to do, in plain words', () => {
    renderInTheme(<TwoStepNotice signInPath="/auth/sign-in" />);
    expect(screen.getByText(/You have admin sections waiting/).parentElement?.textContent).toBe(
      'You have admin sections waiting. They open when you sign in with a one-time code. If you are not asked for one, ask whoever runs sign-in here.',
    );
  });

  it('goes through sign-in and back to the page the person is on', () => {
    renderInTheme(<TwoStepNotice signInPath="/auth/sign-in" />);
    const form = button().closest('form');
    expect([form?.getAttribute('action'), form?.getAttribute('method')]).toEqual([
      '/auth/sign-in',
      'get',
    ]);
    expect(returnTo()?.value).toBe('/admin/people');
  });

  it('keeps the filters in the address for the way back', () => {
    window.history.replaceState(null, '', '/admin/people?status=invited');
    renderInTheme(<TwoStepNotice signInPath="/auth/sign-in" />);
    const form = button().closest('form') as HTMLFormElement;
    form.addEventListener('submit', (event) => event.preventDefault());
    fireEvent.submit(form);
    expect(returnTo()?.value).toBe('/admin/people?status=invited');
  });

  it('is not drawn while sign-in is not wired', () => {
    const { container } = renderInTheme(<TwoStepNotice signInPath={null} />);
    expect(container.textContent).toBe('');
  });
});
