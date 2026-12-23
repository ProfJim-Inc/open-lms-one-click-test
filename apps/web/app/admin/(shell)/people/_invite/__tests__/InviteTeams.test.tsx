import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { anId } from '../../../../../../test/org-units';
import { namesBefore, pageOf } from '../../../../../../test/pages';
import { pickFromLaterPage } from '../../../../../../test/picker';
import { renderInTheme } from '../../../../../../test/render';
import { findUnitsAction } from '../../../roles/_actions/actions';
import * as C from '../../_copy/invites';
import { InviteButton } from '../InviteDialog';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../../_actions/invite-actions', () => ({
  invitePeopleAction: vi.fn(),
  resendInviteAction: vi.fn(),
}));
vi.mock('../../../roles/_actions/actions', () => ({ findUnitsAction: vi.fn() }));

const TEAM = /^Team \(optional\)/;
const UNITS = [...namesBefore('Sales', 25), 'Sales'].map(
  (name) => ({ id: anId(), name, kind: 'team', path: '' }) as const,
);

beforeEach(async () => {
  vi.mocked(findUnitsAction).mockImplementation(async (_text, after) => ({
    kind: 'found',
    ...pageOf(UNITS, after),
  }));
  renderInTheme(<InviteButton setup={{ roles: [], teams: 'some', mailReady: true }} />);
  await userEvent.click(screen.getByRole('button', { name: C.INVITE_PEOPLE }));
});
afterEach(cleanup);

it('reaches a team whose exact name sorts after more than 20 other matches', async () => {
  await pickFromLaterPage({ button: TEAM, search: C.TEAM_SEARCH, find: findUnitsAction }, 'Sales');
  expect(screen.getByRole('button', { name: TEAM }).textContent).toBe('Sales');
});

it('offers "No team" once, above the first page', async () => {
  await userEvent.click(screen.getByRole('button', { name: TEAM }));
  await screen.findByRole('option', { name: C.TEAM_NONE });
  await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
  await screen.findByRole('option', { name: 'Sales' });
  expect(screen.queryByRole('option', { name: C.TEAM_NONE })).toBeNull();
});
