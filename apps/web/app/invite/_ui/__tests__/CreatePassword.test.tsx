import { INVITE_LIMITS } from '@open-lms/contracts';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PasswordResult } from '../../_actions/create-password';
import * as C from '../copy';
import { INVITE, showCreate, TYPED } from './create-password-kit';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(cleanup);

const described = (input: HTMLElement): string =>
  (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');

describe('the step that creates a first password', () => {
  it('keeps who is invited into what, under its own heading', () => {
    showCreate();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(C.CREATE_TITLE);
    expect(screen.getAllByText(INVITE.organisationName).length).toBeGreaterThan(0);
    expect(screen.getByText(INVITE.email)).toBeTruthy();
  });

  it('has one button to send it, and does not offer sign-in yet', () => {
    showCreate();
    const submits = screen
      .getAllByRole('button')
      .filter((button) => button.getAttribute('type') === 'submit');
    expect(submits.map((button) => button.textContent)).toEqual([C.CREATE]);
    expect(screen.queryByRole('button', { name: C.CONTINUE })).toBeNull();
  });

  it('labels two password fields that a password manager fills as a new password', () => {
    const { password, confirm } = showCreate();
    for (const input of [password(), confirm()]) {
      expect(input.type).toBe('password');
      expect(input.autocomplete).toBe('new-password');
      expect(input.required).toBe(true);
    }
    expect(password().name).not.toBe(confirm().name);
  });

  it('says the shortest length under the first field', () => {
    const { password } = showCreate();
    expect(described(password())).toContain(String(INVITE_LIMITS.passwordMin));
  });

  it('carries the email as the user name, so a manager saves the right pair', () => {
    showCreate();
    const name = document.querySelector<HTMLInputElement>('input[autocomplete="username"]');
    expect(name?.value).toBe(INVITE.email);
    expect(name?.readOnly).toBe(true);
    expect(name?.closest('form')).toBe(screen.getByLabelText(C.PASSWORD).closest('form'));
  });

  it('keeps the password out of the address when a browser sends the form before the page is ready', () => {
    const { password } = showCreate();
    expect(password().form?.method).toBe('post');
  });
});

describe('showing what was typed', () => {
  it.each([
    ['the password', C.PASSWORD, C.SHOWN_FIELDS.password],
    ['the second one', C.CONFIRM, C.SHOWN_FIELDS.confirm],
  ])('shows and hides %s on its own', async (_what, label, named) => {
    const { user, fill } = showCreate();
    await fill(TYPED);
    const input = screen.getByLabelText<HTMLInputElement>(label);
    await user.click(screen.getByRole('button', { name: `${C.SHOW} ${named}` }));
    expect(input.type).toBe('text');
    expect(input.value).toBe(TYPED);
    await user.click(screen.getByRole('button', { name: `${C.HIDE} ${named}` }));
    expect(input.type).toBe('password');
  });

  it('leaves the other field hidden, and sends nothing', async () => {
    const { user, confirm, create } = showCreate();
    await user.click(screen.getByRole('button', { name: `${C.SHOW} ${C.SHOWN_FIELDS.password}` }));
    expect(confirm().type).toBe('password');
    expect(create).not.toHaveBeenCalled();
  });
});

describe('what is checked before anything is sent', () => {
  it('asks for both when both are empty, and goes to the first', async () => {
    const { send, password, confirm, create } = showCreate();
    await send();
    expect(described(password())).toContain(C.PASSWORD_PROBLEMS.empty);
    expect(described(confirm())).toContain(C.CONFIRM_PROBLEMS.empty);
    expect(password().getAttribute('aria-invalid')).toBe('true');
    expect(confirm().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(password());
    expect(create).not.toHaveBeenCalled();
  });

  it('says the two differ under the second, and goes there', async () => {
    const { fill, send, password, confirm, create } = showCreate();
    await fill(TYPED, `${TYPED}x`);
    await send();
    expect(described(confirm())).toContain(C.CONFIRM_PROBLEMS.mismatch);
    expect(password().getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(confirm());
    expect(create).not.toHaveBeenCalled();
  });

  it('says a short password is short, without asking the server', async () => {
    const { fill, send, password, create } = showCreate();
    await fill('short');
    await send();
    expect(described(password())).toContain(C.PASSWORD_PROBLEMS.short);
    expect(create).not.toHaveBeenCalled();
  });

  it('says the shortest length once, as the error, and as the hint again when typed in', async () => {
    const { user, fill, send, password } = showCreate();
    await fill('abc');
    await send();
    expect(screen.getAllByText(C.PASSWORD_HINT)).toHaveLength(1);
    expect(described(password())).toBe(C.PASSWORD_PROBLEMS.short);
    await user.type(password(), 'd');
    expect(screen.getAllByText(C.PASSWORD_HINT)).toHaveLength(1);
    expect(described(password())).toBe(C.PASSWORD_HINT);
  });

  it('keeps the shortest length as a hint beside a different error', async () => {
    const { send, password } = showCreate();
    await send();
    expect(described(password())).toContain(C.PASSWORD_PROBLEMS.empty);
    expect(described(password())).toContain(C.PASSWORD_HINT);
  });

  it('takes a line away once its field is typed in again', async () => {
    const { user, send, password, confirm } = showCreate();
    await send();
    await user.type(password(), 'a');
    expect(password().getAttribute('aria-invalid')).toBeNull();
    expect(confirm().getAttribute('aria-invalid')).toBe('true');
  });
});

describe('sending a first password', () => {
  it('sends it once, as typed, by Enter as well as by the button', async () => {
    const { user, fill, create } = showCreate({ kind: 'refused', message: null });
    await fill(` ${TYPED} `);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith(` ${TYPED} `);
  });

  it('shows it is busy, and takes no second send meanwhile', async () => {
    const { user, fill, send, create } = showCreate();
    create.mockImplementation(() => new Promise(() => undefined));
    await fill(TYPED);
    await send();
    const button = screen.getByRole('button', { name: C.CREATING });
    expect(button.getAttribute('aria-busy')).toBe('true');
    await user.click(button);
    await user.keyboard('{Enter}');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('holds both fields as sent until the answer, so a refusal is about what they show', async () => {
    const { user, fill, send, password, confirm, create } = showCreate();
    let answer: (result: PasswordResult) => void = () => undefined;
    create.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await fill(TYPED);
    await send();
    await user.type(password(), 'x');
    expect([password().value, confirm().value]).toEqual([TYPED, TYPED]);
    expect([password().readOnly, confirm().readOnly]).toEqual([true, true]);

    answer({ kind: 'refused', message: null });
    await waitFor(() => expect(password().getAttribute('aria-invalid')).toBe('true'));
    await user.type(password(), 'x');
    expect(password().value).toBe(`${TYPED}x`);
  });
});
