import type { JSX } from 'react';
import { LinkTabs } from '../../../_ui/LinkTabs';

const SECTIONS = [
  { key: 'people', label: 'People', path: '/admin/people' },
  { key: 'groups', label: 'Groups', path: '/admin/people/groups' },
] as const;

export interface SectionNavProps {
  current: 'people' | 'groups';
  /** False for a person who sees only the people of their teams: groups are closed to them. */
  everyone?: boolean;
}

/** The two halves of the People section. Nothing for a person who has only one of them. */
export function SectionNav({ current, everyone = true }: SectionNavProps): JSX.Element | null {
  return everyone ? <LinkTabs label="People and groups" tabs={SECTIONS} current={current} /> : null;
}
