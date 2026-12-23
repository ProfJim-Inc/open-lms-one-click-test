'use client';

import { styled } from '@mui/material/styles';
import { SegmentedTabs } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ShellLink } from './parts';
import { phoneTall } from './touch';

const Tabs = styled(SegmentedTabs)(({ theme }) => ({ '& > [role="tab"]': phoneTall(theme) }));

export interface LinkTab {
  key: string;
  label: string;
  path: string;
}
export interface LinkTabsProps {
  /** What the tabs are the parts of, for a screen reader. */
  label: string;
  tabs: readonly LinkTab[];
  current: string;
}

/**
 * The parts of one section above its heading, as the same tabs that Settings has. Links, so each
 * part has its own address. A phone draws them as tall as a finger needs.
 */
export function LinkTabs({ label, tabs, current }: LinkTabsProps): JSX.Element {
  return (
    <Tabs
      aria-label={label}
      items={tabs.map((tab) => ({ value: tab.key, label: tab.label, href: tab.path }))}
      linkComponent={ShellLink}
      value={current}
    />
  );
}
