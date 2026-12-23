import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import type { OpenedInvite } from '../../../_api/open-invite';
import * as C from '../copy';
import { PRODUCT_NAME } from '../../../admin/_ui/brand';
import { InviteScreen } from '../InviteScreen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const OPEN: OpenedInvite = {
  kind: 'open',
  invite: { organisationName: 'Northwind School', email: 'ana@example.com', landing: '/admin' },
};
const show = (opened: OpenedInvite) =>
  renderInTheme(
    <InviteScreen opened={opened} signInPath="/auth/sign-in" createPassword={vi.fn()} />,
  );
const hidden = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)?.value;

afterEach(cleanup);

describe('the page behind an invite link that works', () => {
  it('says who is invited into what, under one heading', () => {
    show(OPEN);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(C.INVITED);
    expect(screen.getAllByText('Northwind School').length).toBeGreaterThan(0);
    expect(screen.getByText('ana@example.com')).toBeTruthy();
  });

  it('has one button, which goes on without any script, and keeps the email out of the address', () => {
    show(OPEN);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.textContent).toBe(C.CONTINUE);
    expect(buttons[0]?.getAttribute('type')).toBe('submit');
    const form = buttons[0]?.closest('form');
    expect(form?.getAttribute('action')).toBe('/auth/sign-in');
    expect(form?.getAttribute('method')).toBe('post');
  });

  it('sends the page to land on and the email as a hint', () => {
    show(OPEN);
    expect(hidden('returnTo')).toBe('/admin');
    expect(hidden('email')).toBe('ana@example.com');
  });

  it('lands a learner on their own page', () => {
    show({ kind: 'open', invite: { ...OPEN.invite, landing: '/' } });
    expect(hidden('returnTo')).toBe('/');
  });
});

describe('an install that makes no accounts, or an account that has its password', () => {
  it.each(['ready', 'none'] as const)(
    'shows the page as it was when the account is "%s"',
    (account) => {
      show({ kind: 'open', invite: { ...OPEN.invite, account } });
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(C.INVITED);
      expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
        C.CONTINUE,
      ]);
      expect(document.querySelector('input[type="password"]')).toBeNull();
      expect(hidden('returnTo')).toBe('/admin');
      expect(hidden('email')).toBe('ana@example.com');
    },
  );

  it('asks for a first password only when the account needs one', () => {
    show({ kind: 'open', invite: { ...OPEN.invite, account: 'needs_password' } });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(C.CREATE_TITLE);
  });
});

describe('a link the person already came in through', () => {
  it('says they have joined, not that the link is invalid', () => {
    show({ kind: 'joined' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(C.JOINED);
    expect(screen.getByText(C.JOINED_NOTE)).toBeTruthy();
    expect(screen.queryByText(C.ASK_ADMIN)).toBeNull();
  });

  it('has one button, which goes to sign-in without any script', () => {
    show({ kind: 'joined' });
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual([C.SIGN_IN]);
    const form = buttons[0]?.closest('form');
    expect(form?.getAttribute('action')).toBe('/auth/sign-in');
    expect(form?.getAttribute('method')).toBe('get');
    expect(hidden('returnTo')).toBe('/');
    expect(hidden('email')).toBeUndefined();
  });
});

describe('a link that does not work', () => {
  it('says one thing, whatever became of it, and what to do', () => {
    show({ kind: 'invalid' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(C.NOT_VALID);
    expect(screen.getByText(C.ASK_ADMIN)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('form')).toBeNull();
  });
});

describe('a link that could not be checked', () => {
  it('does not call it invalid, and offers to try again', () => {
    show({ kind: 'unavailable' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(C.NOT_CHECKED);
    expect(screen.queryByText(C.ASK_ADMIN)).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

const NEEDS_PASSWORD: OpenedInvite = {
  kind: 'open',
  invite: { ...OPEN.invite, account: 'needs_password' },
};
const STATES = [
  ['a link that works', OPEN, 'Northwind School'],
  ['a link that does not work', { kind: 'invalid' }, PRODUCT_NAME],
  ['a link that could not be checked', { kind: 'unavailable' }, PRODUCT_NAME],
  ['a link already used to join', { kind: 'joined' }, PRODUCT_NAME],
  ['a first password', NEEDS_PASSWORD, 'Northwind School'],
] as const;
const BUTTONS = [
  ['a link that works', OPEN, C.CONTINUE],
  ['a link that could not be checked', { kind: 'unavailable' }, 'Try again'],
  ['a link already used to join', { kind: 'joined' }, C.SIGN_IN],
  ['a first password', NEEDS_PASSWORD, C.CREATE],
] as const;
const styleOf = (part: Element | null | undefined) => getComputedStyle(part as Element);

describe('the card, centred from its icon to its one button', () => {
  it.each(STATES)('centres the icon and whose page it is, for %s', (_what, opened, from) => {
    show(opened);
    const top = screen.getByText(from, { selector: 'p' }).parentElement;
    expect(top?.querySelector('[aria-hidden="true"] svg')).toBeTruthy();
    expect(styleOf(top).justifyItems).toBe('center');
    expect(styleOf(top).textAlign).toBe('center');
  });

  it.each(STATES)('centres the heading and the text under it, for %s', (_what, opened) => {
    show(opened);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(styleOf(heading).textAlign).toBe('center');
    expect(styleOf(heading.nextElementSibling).textAlign).toBe('center');
    expect(heading.nextElementSibling?.tagName).toBe('P');
  });

  it.each(BUTTONS)('centres the one button, for %s', (_what, opened, name) => {
    show(opened);
    const around = screen.getByRole('button', { name }).parentElement;
    expect(styleOf(around).justifyItems).toBe('center');
  });

  it('keeps what belongs to a field at the start of that field', () => {
    show(NEEDS_PASSWORD);
    const field = screen.getByLabelText(C.PASSWORD);
    const form = field.closest('form');
    expect(styleOf(form).textAlign).not.toBe('center');
    expect(styleOf(form).justifyItems).not.toBe('center');
  });
});
