import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import { SettingsPage } from '../settings';
import { ShellMenuProvider } from '../shell-menu';
import type { ShellEntry } from '../shell-model';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const tab = (key: string, label: string, path: string): ShellEntry => ({
  key,
  label,
  path,
  icon: 'gear',
  summary: `${label} summary`,
});
const CONNECTORS = tab('connectors', 'Connectors', '/admin/settings/connectors');
const AUDIT = tab('audit', 'Audit log', '/admin/settings/audit-log');

function open(entry: ShellEntry, tabs: readonly ShellEntry[]) {
  const settings = { ...tab('settings', 'Settings', entry.path), tabs };
  return renderInTheme(
    <ShellMenuProvider groups={[{ key: 'administration', label: 'Admin', entries: [settings] }]}>
      <SettingsPage entry={entry} />
    </ShellMenuProvider>,
  );
}

afterEach(cleanup);

describe('a settings page', () => {
  it('offers each settings page the person may open as a tab that is a real link to it', () => {
    open(AUDIT, [CONNECTORS, AUDIT]);
    const tabs = within(screen.getByRole('tablist', { name: 'Settings' })).getAllByRole('tab');
    expect(tabs.map((item) => [item.tagName, item.textContent, item.getAttribute('href')])).toEqual(
      [
        ['A', 'Connectors', '/admin/settings/connectors'],
        ['A', 'Audit log', '/admin/settings/audit-log'],
      ],
    );
  });

  it('marks only the open one', () => {
    open(AUDIT, [CONNECTORS, AUDIT]);
    const selected = screen.getAllByRole('tab', { selected: true });
    expect(selected.map((item) => item.textContent)).toEqual(['Audit log']);
  });

  it('draws no tabs when there is only one page to open', () => {
    open(AUDIT, [AUDIT]);
    expect(screen.queryByRole('tablist', { name: 'Settings' })).toBeNull();
  });

  it('is headed by its own name and says plainly that it is not built', () => {
    open(AUDIT, [CONNECTORS, AUDIT]);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Audit log');
    expect(screen.getByText('This page is not built yet')).toBeTruthy();
  });
});
