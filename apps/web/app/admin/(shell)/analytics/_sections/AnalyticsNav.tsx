import type { JSX } from 'react';
import { LinkTabs } from '../../../_ui/LinkTabs';

const SECTIONS = [
  { key: 'overview', label: 'Overview', path: '/admin/analytics' },
  { key: 'paths', label: 'Learning paths', path: '/admin/analytics/paths' },
] as const;

export interface AnalyticsNavProps {
  current: (typeof SECTIONS)[number]['key'];
}

/** The two halves of Analytics: the figures, and how people are doing on learning paths. */
export function AnalyticsNav({ current }: AnalyticsNavProps): JSX.Element {
  return <LinkTabs label="Analytics sections" tabs={SECTIONS} current={current} />;
}
