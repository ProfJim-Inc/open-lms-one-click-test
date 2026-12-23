import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ConnectorState } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connected, connection } from '../../../../test/connections';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { disconnect, startSignIn } from '../../_client/learner-api';
import { leaveTo } from '../../_client/leave';
import { THEMES } from '../../_themes';
import { connectorOf } from '../connection-copy';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_client/learner-api', () => ({ startSignIn: vi.fn(), disconnect: vi.fn() }));
vi.mock('../../_client/leave', () => ({ leaveTo: vi.fn() }));

const CONNECT = 'Connect Google Drive';
const DISCONNECT = 'Disconnect Google Drive';
const URL_ = 'https://accounts.example.test/sign-in';
const button = (name: string) => screen.getByRole('button', { name });
const failure = (code: string) => ({
  ok: false as const,
  failure: { code, status: 500, requestId: null },
});
const confirm = () =>
  fireEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Disconnect' }),
  );

beforeEach(() => {
  resetNavigation('/settings');
  vi.mocked(startSignIn).mockReset();
  vi.mocked(disconnect).mockReset();
  vi.mocked(leaveTo).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// Any theme added to THEMES has to pass these too.
describe.each(THEMES)('Settings in $name', ({ Settings }) => {
  const show = (item: ConnectorState, justConnected?: string) =>
    renderInTheme(<Settings connectors={[connectorOf(item)]} justConnected={justConnected} />);

  it('keeps what is read behind an arrow, and shows all of it on a press', () => {
    show(connected());
    const more = button('Google Drive');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/never what is in them|names kept/)).toBeNull();
    expect(screen.queryByText('Connected')).toBeNull();
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/never what is in them/)).toBeTruthy();
    expect(screen.getByText(/42 names kept/)).toBeTruthy();
    fireEvent.click(more);
    expect(screen.queryByText(/never what is in them|names kept/)).toBeNull();
  });

  it('says what is read, and sends the browser to the provider', async () => {
    vi.mocked(startSignIn).mockResolvedValue({ ok: true, data: { url: URL_ } });
    show(connection());
    fireEvent.click(button('Google Drive'));
    expect(screen.getByText(/never what is in them/)).toBeTruthy();
    fireEvent.click(button(CONNECT));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(URL_));
    expect(startSignIn).toHaveBeenCalledWith('google_drive');
    // The browser is on its way, so another press must not start a second sign-in.
    fireEvent.click(button(CONNECT));
    expect(startSignIn).toHaveBeenCalledTimes(1);
  });

  it('says so when it does not work, and can be tried again', async () => {
    vi.mocked(startSignIn).mockResolvedValue(failure('internal'));
    show(connection());
    fireEvent.click(button(CONNECT));
    expect((await screen.findByText(/could not be opened/)).getAttribute('role')).toBe('alert');
    expect(leaveTo).not.toHaveBeenCalled();
    fireEvent.click(button(CONNECT));
    await waitFor(() => expect(startSignIn).toHaveBeenCalledTimes(2));
  });

  it('asks for the page again when the sign-in to the app has ended', async () => {
    vi.mocked(startSignIn).mockResolvedValue(failure('unauthenticated'));
    show(connection());
    fireEvent.click(button(CONNECT));
    await waitFor(() => expect(navigation.refresh).toHaveBeenCalled());
  });

  it('says which account was just connected', () => {
    show(connected(), 'Google Drive');
    expect(screen.getByRole('status').textContent).toBe('Google Drive is connected.');
  });

  it.each<[ConnectorState['status'], ConnectorState['problem'], string, RegExp]>([
    ['connected', null, 'Connected', /42 names kept/],
    ['syncing', null, 'Reading', /The first read takes a minute or two/],
    ['failed', 'unavailable', 'Not up to date', /It is tried again by itself/],
    ['failed', 'app_refused', 'Not up to date', /not set up correctly here/],
    ['needs_reconnecting', 'key_refused', 'Needs you', /no longer lets this app in/],
  ])('says what %s (%s) means, and can disconnect', (status, problem, state, text) => {
    show(connected({ status, problem }));
    // What needs the person shows at once. That all is well does not have to.
    expect(screen.queryByText(state) === null).toBe(state === 'Connected');
    fireEvent.click(button('Google Drive'));
    expect(screen.getByText(state)).toBeTruthy();
    expect(screen.getByText(text)).toBeTruthy();
    expect(button(DISCONNECT)).toBeTruthy();
  });

  it('can connect again when it needs the person', async () => {
    vi.mocked(startSignIn).mockResolvedValue({ ok: true, data: { url: URL_ } });
    show(connected({ status: 'needs_reconnecting' }));
    fireEvent.click(button('Connect again to Google Drive'));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(URL_));
  });

  it('refreshes while the first read runs, and gives up after two minutes', () => {
    vi.useFakeTimers();
    show(connection({ status: 'syncing' }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(navigation.refresh).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(600_000));
    expect(navigation.refresh).toHaveBeenCalledTimes(24);
  });

  it('asks before it disconnects, then shows it as not connected', async () => {
    vi.mocked(disconnect).mockResolvedValue({ ok: true, data: null });
    show(connected());
    fireEvent.click(button('Google Drive'));
    fireEvent.click(button(DISCONNECT));
    expect(disconnect).not.toHaveBeenCalled();
    confirm();
    expect(await screen.findByText('Google Drive is disconnected.')).toBeTruthy();
    expect(screen.queryByText(/names kept/)).toBeNull();
    expect(screen.queryByText('Connected')).toBeNull();
    expect(button(CONNECT)).toBeTruthy();
  });

  it('keeps it when the person changes their mind', () => {
    show(connected());
    fireEvent.click(button(DISCONNECT));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(disconnect).not.toHaveBeenCalled();
  });

  it('says so when it could not disconnect, and still shows it as connected', async () => {
    vi.mocked(disconnect).mockResolvedValue(failure('offline'));
    show(connected());
    fireEvent.click(button(DISCONNECT));
    confirm();
    expect(await screen.findByText(/could not be disconnected/)).toBeTruthy();
    expect(button(DISCONNECT)).toBeTruthy();
  });

  it('draws an account the project has no picture for', () => {
    show(connection({ provider: 'other', name: 'Other' }));
    expect(button('Connect Other')).toBeTruthy();
    expect(document.querySelector('li img')).toBeNull();
  });
});
