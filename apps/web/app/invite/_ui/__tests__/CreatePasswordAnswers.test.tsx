import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PasswordResult } from '../../_actions/create-password';
import * as C from '../copy';
import {
  INVITE,
  showCreate,
  SIGN_IN_PATH,
  TYPED,
  watchSignIn,
  type Shown,
} from './create-password-kit';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const logs = (['error', 'warn', 'info', 'log'] as const).map((level) =>
  vi.spyOn(console, level).mockImplementation(() => undefined),
);
const reveal = vi.fn();
let signIn: ReturnType<typeof watchSignIn>;

beforeEach(() => {
  signIn = watchSignIn();
  // jsdom has no scrolling of its own.
  Element.prototype.scrollIntoView = reveal.mockReset();
});
afterEach(() => {
  signIn.stop();
  cleanup();
  logs.forEach((log) => log.mockClear());
});

async function sent(answer: PasswordResult): Promise<Shown> {
  const shown = showCreate(answer);
  await shown.fill(TYPED);
  await shown.send();
  return shown;
}
const heading = () => screen.getByRole('heading', { level: 1 });
const TO_SIGN_IN = {
  action: SIGN_IN_PATH,
  method: 'post',
  fields: { returnTo: INVITE.landing, email: INVITE.email },
};

describe('once the password is created', () => {
  it('goes on to sign-in by itself, for the same page and person as the button did before', async () => {
    await sent({ kind: 'set' });
    await waitFor(() => expect(signIn.asked).toEqual([TO_SIGN_IN]));
    expect(heading().textContent).toBe(C.CREATED);
  });

  it('keeps the button, for a browser that did not go on', async () => {
    const { user } = await sent({ kind: 'set' });
    await user.click(await screen.findByRole('button', { name: C.CONTINUE }));
    expect(signIn.asked).toEqual([TO_SIGN_IN, TO_SIGN_IN]);
  });

  it('never puts the password in an address, a field that is sent on, or a log', async () => {
    const before = window.location.href;
    await sent({ kind: 'set' });
    await waitFor(() => expect(signIn.asked).toHaveLength(1));
    expect(window.location.href).toBe(before);
    expect(JSON.stringify(signIn.asked)).not.toContain(TYPED);
    expect(document.body.innerHTML).not.toContain(TYPED);
    expect(JSON.stringify(logs.map((log) => log.mock.calls))).not.toContain(TYPED);
  });
});

describe('a password the server refused', () => {
  it("shows the server's line under the field, and goes back to it", async () => {
    const { password, confirm } = await sent({ kind: 'refused', message: 'Use a number.' });
    await waitFor(() => expect(password().getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText('Use a number.')).toBeTruthy();
    expect(document.activeElement).toBe(password());
    expect(confirm().getAttribute('aria-invalid')).toBeNull();
    expect(password().value).toBe(TYPED);
    expect(signIn.asked).toEqual([]);
  });

  it('has a line of its own when the server gave none', async () => {
    await sent({ kind: 'refused', message: null });
    expect(await screen.findByText(C.NOT_ACCEPTED)).toBeTruthy();
  });
});

/** What a phone-wide screen sets on an element. jsdom has no width, so it never applies this itself. */
const onPhone = (element: Element, property: string): string[] =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule instanceof CSSMediaRule && rule.media.mediaText.includes('max-width'))
    .flatMap((rule) => [...(rule as CSSMediaRule).cssRules] as CSSStyleRule[])
    .filter((rule) => element.matches(rule.selectorText))
    .map((rule) => rule.style.getPropertyValue(property));

describe('when no clear answer came', () => {
  it.each(['unavailable', 'wait'] as const)(
    'announces "%s" above the button and keeps what was typed',
    async (kind) => {
      const { password, confirm } = await sent({ kind });
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(C.FORM_PROBLEMS[kind]);
      expect(alert.contains(screen.getByRole('button', { name: C.TRY_AGAIN }))).toBe(false);
      expect(password().value).toBe(TYPED);
      expect(confirm().value).toBe(TYPED);
      expect(screen.getByRole('button', { name: C.CREATE })).toBeTruthy();
    },
  );

  it('is centred above the button, as no field is at fault', async () => {
    await sent({ kind: 'unavailable' });
    const alert = await screen.findByRole('alert');
    const around = screen.getByRole('button', { name: C.CREATE }).parentElement as HTMLElement;
    expect(getComputedStyle(alert.closest('[data-tone]') as Element).textAlign).toBe('center');
    expect(alert.compareDocumentPosition(around)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('puts the button under the message on a phone, where beside it the text has no room', async () => {
    await sent({ kind: 'unavailable' });
    const notice = (await screen.findByRole('alert')).closest('[data-tone]') as HTMLElement;
    expect(onPhone(notice, 'flex-direction')).toEqual(['column']);
    expect(getComputedStyle(notice).flexDirection).not.toBe('column');
  });

  it('brings the message and the button into view, for a low screen', async () => {
    const { user } = await sent({ kind: 'unavailable' });
    const alert = await screen.findByRole('alert');
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(reveal).toHaveBeenCalledWith({ block: 'nearest' });
    const shown = reveal.mock.contexts[0] as HTMLElement;
    expect(shown.contains(alert)).toBe(true);
    expect(shown.contains(screen.getByRole('button', { name: C.CREATE }))).toBe(true);
    await user.click(screen.getByRole('button', { name: C.TRY_AGAIN }));
    await waitFor(() => expect(reveal).toHaveBeenCalledTimes(2));
  });

  it('does not move the page for a line under a field', async () => {
    await sent({ kind: 'refused', message: null });
    await screen.findByText(C.NOT_ACCEPTED);
    expect(reveal).not.toHaveBeenCalled();
  });

  it('says the same when the call itself fails', async () => {
    const shown = showCreate();
    shown.create.mockRejectedValue(new Error('offline'));
    await shown.fill(TYPED);
    await shown.send();
    expect((await screen.findByRole('alert')).textContent).toBe(C.FORM_PROBLEMS.unavailable);
  });

  it('sends the same password again from "Try again", and goes on when that works', async () => {
    const { user, create } = await sent({ kind: 'unavailable' });
    create.mockResolvedValue({ kind: 'set' });
    await user.click(await screen.findByRole('button', { name: C.TRY_AGAIN }));
    await waitFor(() => expect(signIn.asked).toEqual([TO_SIGN_IN]));
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenLastCalledWith(TYPED);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('when a password cannot be created through this link any more', () => {
  it('says a password already exists, and offers sign-in as this person', async () => {
    const { user } = await sent({ kind: 'has_password' });
    await waitFor(() => expect(heading().textContent).toBe(C.HAS_PASSWORD));
    expect(document.activeElement).toBe(heading());
    expect(screen.queryByLabelText(C.PASSWORD)).toBeNull();
    await user.click(screen.getByRole('button', { name: C.SIGN_IN }));
    expect(signIn.asked).toEqual([TO_SIGN_IN]);
  });

  it('says the person has already joined, and offers sign-in', async () => {
    const { user } = await sent({ kind: 'joined' });
    await waitFor(() => expect(heading().textContent).toBe(C.JOINED));
    expect(document.activeElement).toBe(heading());
    await user.click(screen.getByRole('button', { name: C.SIGN_IN }));
    expect(signIn.asked).toEqual([{ ...TO_SIGN_IN, method: 'get', fields: { returnTo: '/' } }]);
  });

  it('says the link is no longer valid when it stopped working meanwhile', async () => {
    await sent({ kind: 'link_gone' });
    await waitFor(() => expect(heading().textContent).toBe(C.NOT_VALID));
    expect(document.activeElement).toBe(heading());
    expect(screen.getByText(C.ASK_ADMIN)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('falls back to plain sign-in when no account is waiting for a password', async () => {
    const { user } = await sent({ kind: 'no_account' });
    await waitFor(() => expect(heading().textContent).toBe(C.INVITED));
    await user.click(screen.getByRole('button', { name: C.CONTINUE }));
    expect(signIn.asked).toEqual([TO_SIGN_IN]);
  });

  it('goes nowhere by itself in any of these', async () => {
    await sent({ kind: 'has_password' });
    await waitFor(() => expect(heading().textContent).toBe(C.HAS_PASSWORD));
    expect(signIn.asked).toEqual([]);
  });
});
