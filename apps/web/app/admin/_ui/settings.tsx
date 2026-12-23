'use client';

import { EmptyState, PageHeader, SegmentedTabs } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { AdminIcon } from './AdminIcon';
import { Card, PageStack, ShellLink } from './parts';
import { useShellMenu } from './shell-menu';
import type { ShellEntry } from './shell-model';

const SETTINGS_KEY = 'settings';
const SETTINGS_LABEL = 'Settings';

/** The settings pages this person may open, as the design system's link tabs; the open one is marked. */
export function SettingsTabs({ current }: { current: string }): JSX.Element | null {
  const tabs = useShellMenu().find((entry) => entry.key === SETTINGS_KEY)?.tabs ?? [];
  if (tabs.length < 2) {
    return null;
  }
  return (
    <SegmentedTabs
      aria-label={SETTINGS_LABEL}
      items={tabs.map((tab) => ({ value: tab.key, label: tab.label, href: tab.path }))}
      linkComponent={ShellLink}
      value={current}
    />
  );
}

/** A settings page whose screen comes in a later change: the tabs, its heading, an empty state. */
export function SettingsPage({ entry }: { entry: ShellEntry }): JSX.Element {
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={<SettingsTabs current={entry.key} />}
        title={entry.label}
        description={entry.summary}
      />
      <Card>
        <EmptyState
          icon={<AdminIcon name={entry.icon} />}
          title="This page is not built yet"
          body={`${entry.label} arrives in a later change. Nothing is missing from your account.`}
        />
      </Card>
    </PageStack>
  );
}
