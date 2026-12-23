import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { connected, connection } from '../../../../test/connections';
import { signedInAs } from '../../../../test/me';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { listMyConnections } from '../../../_api/connections';
import { readMcpConnection } from '../../../_api/mcp-connection';
import { loadMe } from '../../../_api/me';
import SettingsPage from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/connections', () => ({ listMyConnections: vi.fn() }));
vi.mock('../../../_api/mcp-connection', () => ({ readMcpConnection: vi.fn() }));

const ADDRESS = 'https://learn.example.org/mcp';
const BROKEN = {
  ok: false,
  failure: { code: 'internal', status: 500, requestId: null },
} as const;

const open = async (query: Record<string, string> = {}) =>
  renderInTheme(await SettingsPage({ searchParams: Promise.resolve(query) }));
const answer = (items: Parameters<typeof connection>[0][]) =>
  vi.mocked(listMyConnections).mockResolvedValue({
    ok: true,
    data: { items: items.map((item) => connection(item)) },
  });

beforeEach(() => {
  resetNavigation('/settings');
  vi.mocked(loadMe).mockResolvedValue(signedInAs());
  vi.mocked(readMcpConnection).mockResolvedValue({
    ok: true,
    data: { enabled: false, url: null, providers: [] },
  });
});
afterEach(cleanup);

it('believes "connected" in the address only when it is true', async () => {
  answer([connection()]);
  await open({ connected: 'google_drive' });
  expect(screen.getByRole('status').textContent).toBe('');
  cleanup();
  answer([connected()]);
  await open({ connected: 'google_drive' });
  expect(screen.getByRole('status').textContent).toBe('Google Drive is connected.');
});

it('says so while an admin has not set up any', async () => {
  answer([]);
  await open();
  expect(screen.getByText('Your admin has not turned on any connectors yet.')).toBeTruthy();
});

it('shows the accounts first and the assistants below them', async () => {
  answer([connection()]);
  vi.mocked(readMcpConnection).mockResolvedValue({
    ok: true,
    data: { enabled: true, url: ADDRESS, providers: ['claude'] },
  });
  await open();
  const connect = screen.getByRole('button', { name: 'Connect Google Drive' });
  const assistants = screen.getByRole('region', { name: 'MCP connections' });
  expect(assistants.textContent).toContain(ADDRESS);
  expect(connect.compareDocumentPosition(assistants)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});

it.each([
  ['the accounts', () => vi.mocked(listMyConnections).mockResolvedValue(BROKEN)],
  ['the assistants', () => vi.mocked(readMcpConnection).mockResolvedValue(BROKEN)],
])('says why when %s cannot be read', async (_what, fail) => {
  answer([connection()]);
  fail();
  await open();
  expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull();
  expect(screen.getByRole('button', { name: /Try again/ })).toBeTruthy();
});
