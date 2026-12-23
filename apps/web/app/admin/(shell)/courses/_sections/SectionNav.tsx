import type { JSX } from 'react';
import { LinkTabs } from '../../../_ui/LinkTabs';

const SECTIONS = [
  { key: 'courses', label: 'Courses', path: '/admin/courses' },
  { key: 'library', label: 'Library', path: '/admin/courses/library' },
  { key: 'paths', label: 'Learning paths', path: '/admin/courses/paths' },
] as const;

export interface SectionNavProps {
  current: (typeof SECTIONS)[number]['key'];
}

/** The Courses section: the courses, what they are put together from, and the paths they form. */
export function SectionNav({ current }: SectionNavProps): JSX.Element {
  return <LinkTabs label="Courses, library and learning paths" tabs={SECTIONS} current={current} />;
}
