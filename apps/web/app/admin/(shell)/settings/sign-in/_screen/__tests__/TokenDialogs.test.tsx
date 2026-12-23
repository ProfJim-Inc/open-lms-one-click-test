import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import { aToken, TOKEN_ID } from '../../../../../../../test/sign-in';
import type { ScimToken } from '@open-lms/contracts';
import { createTokenAction, revokeTokenAction } from '../../_actions/actions';
import type { ChangeReason } from '../../_copy/reasons';
import { SyncCard } from '../SyncCard';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({
  createTokenAction: vi.fn(),
  revokeTokenAction: vi.fn(),
}));

const SECRET = 'scim_secret-value';
const card = (items: ScimToken[]) => (
  <SyncCard view={{ address: null, tokens: { kind: 'list', items } }} />
);
const show = (items: ScimToken[] = []) => renderInTheme(card(items));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = () => within(screen.getByRole('dialog'));
const refused = (reason: ChangeReason) => ({ kind: 'refused', reason, requestId: null }) as const;
const created = { kind: 'created', id: TOKEN_ID, token: SECRET } as const;
const user = () => userEvent.setup();

async function make(name: string, actor = user()): Promise<void> {
  await actor.click(button('Create token'));
  if (name !== '') {
    await actor.type(dialog().getByRole('textbox', { name: 'Name' }), name);
  }
  await actor.click(dialog().getByRole('button', { name: 'Create token' }));
}

beforeEach(() => {
  vi.mocked(createTokenAction).mockReset();
  vi.mocked(revokeTokenAction).mockReset();
  Object.values(router).forEach((mock) => mock.mockReset());
});
afterEach(cleanup);

describe('making a token', () => {
  it('sends the name that was typed', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(created);
    show();
    await make('Okta');
    expect(createTokenAction).toHaveBeenCalledWith({ label: 'Okta' });
    expect(router.refresh).toHaveBeenCalled();
  });

  it('needs no name', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(created);
    show();
    await make('');
    expect(createTokenAction).toHaveBeenCalledWith({ label: '' });
  });

  it('shows the secret once, says it will not be shown again, and copies it', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(created);
    const actor = user();
    show();
    await make('Okta', actor);
    expect(await screen.findByRole('dialog', { name: 'Copy your token now' })).toBeTruthy();
    // As text that wraps, never in a field that would cut a long secret short.
    expect(dialog().getByText(SECRET).tagName).toBe('CODE');
    expect(dialog().getByText('Token')).toBeTruthy();
    expect(dialog().getByRole('alert').textContent).toMatch(/You will not see it again/);
    await actor.click(dialog().getByRole('button', { name: 'Copy token' }));
    expect(await navigator.clipboard.readText()).toBe(SECRET);
    expect(dialog().getByRole('button', { name: 'Copied' })).toBeTruthy();
  });

  it('puts the focus on the way to copy the secret', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(created);
    show();
    await make('Okta');
    await waitFor(() =>
      expect(document.activeElement).toBe(dialog().getByRole('button', { name: 'Copy token' })),
    );
  });

  it('keeps the secret on screen when the page behind it is pressed', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(created);
    const actor = user();
    show();
    await make('Okta', actor);
    await screen.findByRole('dialog', { name: 'Copy your token now' });
    await actor.click(document.querySelector('[data-overlay-scrim]') as HTMLElement);
    expect(dialog().getByText(SECRET)).toBeTruthy();
  });

  it('keeps the secret on screen when Escape is pressed', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(created);
    const actor = user();
    show();
    await make('Okta', actor);
    await screen.findByRole('dialog', { name: 'Copy your token now' });
    await actor.keyboard('{Escape}');
    expect(dialog().getByText(SECRET)).toBeTruthy();
  });

  it('forgets the secret when the dialog is closed, and says the token was made', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(created);
    const actor = user();
    show();
    await make('Okta', actor);
    await actor.click(await dialog().findByRole('button', { name: 'Done' }));
    expect(document.body.innerHTML).not.toContain(SECRET);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getAllByText('The token was made.').length).toBeGreaterThan(0);
    expect(document.activeElement).toBe(button('Create token'));
    await actor.click(button('Create token'));
    expect(dialog().getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('');
    expect(document.body.innerHTML).not.toContain(SECRET);
  });

  it('says the name is wrong when the API will not take it', async () => {
    vi.mocked(createTokenAction).mockResolvedValue({ kind: 'invalid' });
    show();
    await make('Okta');
    expect(await dialog().findByText(/^Keep the name to 200 characters/)).toBeTruthy();
    expect(document.activeElement).toBe(dialog().getByRole('textbox', { name: 'Name' }));
  });

  it('says why no token was made, and stays open', async () => {
    vi.mocked(createTokenAction).mockResolvedValue(refused('not_allowed'));
    show();
    await make('Okta');
    expect((await dialog().findByRole('alert')).textContent).toMatch(/You are not allowed/);
    expect(dialog().queryByRole('button', { name: 'Copy token' })).toBeNull();
  });
});

describe('revoking a token', () => {
  const TOKEN = aToken({ label: 'Okta' });
  const confirmation = () => within(screen.getByRole('alertdialog'));

  it('asks first, saying what stops', async () => {
    show([TOKEN]);
    await user().click(button('Revoke the token Okta'));
    expect(screen.getByRole('alertdialog', { name: 'Revoke the token Okta?' })).toBeTruthy();
    expect(confirmation().getByText(/refused from its next request/)).toBeTruthy();
    await user().click(confirmation().getByRole('button', { name: 'Cancel' }));
    expect(revokeTokenAction).not.toHaveBeenCalled();
  });

  it('revokes it and says so once the row shows it', async () => {
    vi.mocked(revokeTokenAction).mockResolvedValue({ kind: 'revoked' });
    const { rerender } = show([TOKEN]);
    await user().click(button('Revoke the token Okta'));
    await user().click(confirmation().getByRole('button', { name: 'Revoke token' }));
    expect(revokeTokenAction).toHaveBeenCalledWith(TOKEN_ID);
    expect(router.refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(card([{ ...TOKEN, revokedAt: '2026-12-22T10:00:00.000Z' }]));
    const said = screen.getAllByText('The token was revoked.');
    expect(
      said.some((element) => element.closest('[tabindex="-1"]') === document.activeElement),
    ).toBe(true);
    expect(screen.queryByRole('button', { name: /^Revoke/ })).toBeNull();
  });

  it('says why a token was not revoked', async () => {
    vi.mocked(revokeTokenAction).mockResolvedValue(refused('unreachable'));
    show([TOKEN]);
    await user().click(button('Revoke the token Okta'));
    await user().click(confirmation().getByRole('button', { name: 'Revoke token' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not reach the server/);
    expect(button('Reload')).toBeTruthy();
  });
});
