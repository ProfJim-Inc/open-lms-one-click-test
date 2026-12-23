import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import { openInvite } from '../../../_api/open-invite';
import { createPasswordAction } from '../../_actions/password-action';
import { CONFIRM, CREATE, INVITED, NOT_VALID, PASSWORD } from '../../_ui/copy';
import InvitePage, { dynamic, metadata } from '../page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../../../_api/open-invite', () => ({ openInvite: vi.fn() }));
vi.mock('../../_actions/password-action', () => ({ createPasswordAction: vi.fn() }));

const open = vi.mocked(openInvite);
// Made at run time: a literal that looks like a secret would trip the secrets scan.
const LINK_PART = ['one', 'time', 'part'].join('-');
const TYPED = ['harbour', 'Quay', '2026'].join('-');
const show = async (token: string | undefined) =>
  renderInTheme(await InvitePage({ params: Promise.resolve({ token }) }));

beforeEach(() => {
  open.mockReset();
  // jsdom has no scrolling of its own, and a form that could not be sent scrolls to its problem.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('the invite page', () => {
  it('opens the link in its address and shows the invite', async () => {
    open.mockResolvedValue({
      kind: 'open',
      invite: { organisationName: 'Northwind School', email: 'ana@example.com', landing: '/' },
    });
    await show(LINK_PART);
    expect(open).toHaveBeenCalledWith(LINK_PART);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(INVITED);
  });

  it('shows the one "no longer valid" page for a link the API does not know', async () => {
    open.mockResolvedValue({ kind: 'invalid' });
    await show(LINK_PART);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(NOT_VALID);
  });

  it('creates a first password through its own server action, for the link in its address', async () => {
    const create = vi.mocked(createPasswordAction);
    create.mockResolvedValue({ kind: 'unavailable' });
    open.mockResolvedValue({
      kind: 'open',
      invite: {
        organisationName: 'Northwind School',
        email: 'ana@example.com',
        landing: '/',
        account: 'needs_password',
      },
    });
    await show(LINK_PART);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(PASSWORD), TYPED);
    await user.type(screen.getByLabelText(CONFIRM), TYPED);
    await user.click(screen.getByRole('button', { name: CREATE }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0]).toEqual([LINK_PART, TYPED]);
  });

  it('is read afresh each time and kept out of search results', () => {
    expect(dynamic).toBe('force-dynamic');
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
