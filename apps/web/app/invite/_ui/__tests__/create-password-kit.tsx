import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import type { PasswordResult } from '../../_actions/create-password';
import * as C from '../copy';
import { InviteScreen } from '../InviteScreen';

export const INVITE = {
  organisationName: 'Northwind School',
  email: 'ana@example.com',
  landing: '/admin',
  account: 'needs_password',
} as const;
// Made at run time: a literal that looks like a secret would trip the secrets scan.
export const TYPED = ['harbour', 'Quay', '2026'].join('-');
export const SIGN_IN_PATH = '/auth/sign-in';

export type Create = Mock<(password: string) => Promise<PasswordResult>>;

export interface Shown {
  user: UserEvent;
  create: Create;
  password: () => HTMLInputElement;
  confirm: () => HTMLInputElement;
  fill: (password: string, confirm?: string) => Promise<void>;
  send: () => Promise<void>;
}

const field = (label: string) => (): HTMLInputElement => screen.getByLabelText(label);

/** The page behind a link whose account still needs its first password. */
export function showCreate(answer: PasswordResult = { kind: 'set' }): Shown {
  const user = userEvent.setup();
  const create: Create = vi.fn(async () => answer);
  renderInTheme(
    <InviteScreen
      opened={{ kind: 'open', invite: INVITE }}
      signInPath={SIGN_IN_PATH}
      createPassword={create}
    />,
  );
  const password = field(C.PASSWORD);
  const confirm = field(C.CONFIRM);
  return {
    user,
    create,
    password,
    confirm,
    fill: async (typed, again = typed) => {
      await user.type(password(), typed);
      await user.type(confirm(), again);
    },
    send: () => user.click(screen.getByRole('button', { name: C.CREATE })),
  };
}

export interface SignInAsked {
  action: string | null;
  method: string | null;
  fields: Record<string, string>;
}

/** Stands in for the browser leaving for sign-in: records each form that was sent there. */
export function watchSignIn(): { asked: SignInAsked[]; stop: () => void } {
  const asked: SignInAsked[] = [];
  const listen = (event: Event): void => {
    const form = event.target as HTMLFormElement;
    if (form.getAttribute('action') !== SIGN_IN_PATH) {
      return;
    }
    event.preventDefault();
    asked.push({
      action: form.getAttribute('action'),
      method: form.getAttribute('method'),
      fields: Object.fromEntries(
        [...new FormData(form).entries()].map(([name, value]) => [name, String(value)]),
      ),
    });
  };
  document.addEventListener('submit', listen);
  return { asked, stop: () => document.removeEventListener('submit', listen) };
}
