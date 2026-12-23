import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GROUP_ID } from '../../../../../../../test/groups';
import { renderInTheme } from '../../../../../../../test/render';
import { NewGroup } from '../NewGroup';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/' }));
const actions = vi.hoisted(() => ({ makeGroupAction: vi.fn() }));
vi.mock('../../_actions/actions', () => actions);

const name = () => screen.getByRole('textbox', { name: 'Name' });
const make = () => userEvent.click(screen.getByRole('button', { name: 'Make group' }));

beforeEach(() => {
  [...Object.values(router), actions.makeGroupAction].forEach((mock) => mock.mockReset());
  renderInTheme(<NewGroup />);
});
afterEach(cleanup);

describe('making a group', () => {
  it('starts at the name, sends both fields and goes to the new group', async () => {
    actions.makeGroupAction.mockResolvedValue({ kind: 'created', id: GROUP_ID });
    expect(document.activeElement).toBe(name());
    await userEvent.type(name(), 'Field  sales');
    await make();
    expect(actions.makeGroupAction).toHaveBeenCalledWith({
      name: 'Field sales',
      description: null,
    });
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(`/admin/people/groups/${GROUP_ID}?created=1`),
    );
  });

  it('does not send a group without a name', async () => {
    await make();
    expect(
      screen.getByText('Give the group a name of up to 200 characters, with no hidden ones.'),
    ).toBeTruthy();
    expect(actions.makeGroupAction).not.toHaveBeenCalled();
  });

  it.each([
    ['name_taken', /Another group already has this name/],
    ['not_allowed', /You are not allowed to change groups/],
  ])('says why it was refused: %s', async (reason, text) => {
    actions.makeGroupAction.mockResolvedValue({ kind: 'refused', reason, requestId: null });
    await userEvent.type(name(), 'Field sales');
    await make();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('asks who is signed in again after a sign-out', async () => {
    const reason = 'signed_out';
    actions.makeGroupAction.mockResolvedValue({ kind: 'refused', reason, requestId: null });
    await userEvent.type(name(), 'Field sales');
    await make();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });
});
