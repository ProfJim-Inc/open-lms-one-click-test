import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ConnectorAppState } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../../../test/me';
import { renderInTheme } from '../../../../../../test/render';
import type { ApiFailure } from '../../../../../_api/admin-call';
import { fetchConnectorApps } from '../../../../../_api/connector-apps';
import { loadMe } from '../../../../../_api/me';
import { turnOffAction, turnOnAction } from '../_actions/actions';
import ConnectorsPage from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../_api/connector-apps', () => ({ fetchConnectorApps: vi.fn() }));
vi.mock('../_actions/actions', () => ({
  turnOnAction: vi.fn(),
  turnOffAction: vi.fn(),
}));

const RETURN_URL = 'https://lms.example.test/connections/return';
const drive: ConnectorAppState = {
  provider: 'google_drive',
  name: 'Google Drive',
  returnUrl: RETURN_URL,
  clientId: null,
  savedAt: null,
  people: 0,
  lastSyncedAt: null,
};
const added = { clientId: 'client', savedAt: '2026-12-01T09:00:00.000Z', people: 3 };
const jira: ConnectorAppState = { ...drive, provider: 'jira', name: 'Jira' };

const answer = (first: Partial<ConnectorAppState> = {}, second: typeof first = {}) =>
  vi.mocked(fetchConnectorApps).mockResolvedValue({
    ok: true,
    data: {
      items: [
        { ...drive, ...first },
        { ...jira, ...second },
      ],
    },
  });
const open = async () => renderInTheme(await ConnectorsPage());
// The table and the cards are both in the page; without a layout only the cards are shown.
const shown = () => within(screen.getByRole('list'));
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pick = (name: RegExp) => {
  click('Add a source');
  click(name);
};
const choose = (source: string, action: string) => {
  click(`Actions for ${source}`);
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
};
const confirm = () =>
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadMe).mockResolvedValue(signedInAs('admin'));
});
afterEach(cleanup);

describe('what the page shows', () => {
  it('lists only what was added, with no button to connect in the row', async () => {
    answer(added);
    await open();
    expect(screen.getByRole('list').textContent).toContain('Google Drive');
    expect(shown().getByText('3 people')).toBeTruthy();
    expect(screen.queryByText('Jira')).toBeNull();
    expect(screen.queryByRole('button', { name: /connect/i })).toBeNull();
  });

  it('counts what was added in its heading', async () => {
    answer(added);
    await open();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      '1 of 2 added, all read-only',
    );
    cleanup();
    answer(added, added);
    await open();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      '2 of 2 added, all read-only',
    );
  });

  it('says so when nothing was added', async () => {
    answer();
    await open();
    expect(screen.getByText('No sources yet')).toBeTruthy();
  });

  it.each<[ApiFailure, string]>([
    [{ kind: 'not_found' }, 'Connectors are off on this server'],
    [{ kind: 'unavailable', reason: 'network' }, 'We could not reach the server'],
  ])('says why there is no list for %j', async (failure, title) => {
    vi.mocked(fetchConnectorApps).mockResolvedValue({ ok: false, ...failure });
    await open();
    expect(screen.getByText(title)).toBeTruthy();
  });
});

describe('adding a source', () => {
  it('offers the ones this system has that were not added yet', async () => {
    answer(added);
    await open();
    click('Add a source');
    const rows = within(screen.getByRole('dialog')).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringContaining('Jira')]);
  });

  it('says so when every one is added', async () => {
    answer(added, added);
    await open();
    click('Add a source');
    expect(screen.getByText('Every connector this system has is added.')).toBeTruthy();
  });

  it('shows the return address, sends the app and says learners can connect it', async () => {
    answer();
    vi.mocked(turnOnAction).mockResolvedValue({ kind: 'done' });
    await open();
    pick(/Google Drive/);
    expect(screen.getByLabelText<HTMLInputElement>('Return address').value).toBe(RETURN_URL);
    expect(screen.getByLabelText<HTMLInputElement>('Client secret').type).toBe('password');
    type('Client ID', 'client');
    type('Client secret', 'word');
    click('Add');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(turnOnAction).toHaveBeenCalledWith('google_drive', null, {
      clientId: 'client',
      clientSecret: 'word',
    });
    expect(screen.getByRole('status').textContent).toBe(
      'Google Drive is added. Learners can connect it.',
    );
  });

  it('says what the server still needs when nobody could sign in', async () => {
    vi.mocked(fetchConnectorApps).mockResolvedValue({ ok: true, data: { items: [] } });
    await open();
    click('Add a source');
    expect(screen.getByText(/needs a return address on the server first/)).toBeTruthy();
    expect(screen.queryByText('Every connector this system has is added.')).toBeNull();
  });

  it('keeps what was typed and says why it was not saved', async () => {
    answer(added);
    vi.mocked(turnOnAction).mockResolvedValue({ kind: 'invalid' });
    await open();
    choose('Google Drive', 'Edit');
    type('Client ID', 'two words');
    click('Save');
    expect((await screen.findByRole('alert')).textContent).toMatch(/without spaces/);
    expect(screen.getByLabelText<HTMLInputElement>('Client ID').value).toBe('two words');
  });
});

describe('removing a source', () => {
  it('says who is disconnected before it does anything', async () => {
    answer(added);
    vi.mocked(turnOffAction).mockResolvedValue({ kind: 'done' });
    await open();
    choose('Google Drive', 'Remove');
    expect(screen.getByText(/3 people will be disconnected/)).toBeTruthy();
    expect(turnOffAction).not.toHaveBeenCalled();
    confirm();
    expect(await screen.findByText('Google Drive is removed.')).toBeTruthy();
    expect(turnOffAction).toHaveBeenCalledWith('google_drive', added.savedAt);
  });

  it('keeps the dialog open when another admin changed it meanwhile', async () => {
    answer(added);
    vi.mocked(turnOffAction).mockResolvedValue({ kind: 'changed' });
    await open();
    choose('Google Drive', 'Remove');
    confirm();
    expect(await screen.findByText(/Someone else changed or removed this/)).toBeTruthy();
    expect(screen.queryByText('Google Drive is removed.')).toBeNull();
  });

  it('says so when the call never got there', async () => {
    answer(added);
    vi.mocked(turnOffAction).mockRejectedValue(new Error('offline'));
    await open();
    choose('Google Drive', 'Remove');
    confirm();
    expect(await screen.findByText(/could not be reached/)).toBeTruthy();
  });
});
