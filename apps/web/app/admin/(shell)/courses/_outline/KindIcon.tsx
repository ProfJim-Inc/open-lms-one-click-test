import type { JSX } from 'react';
import type { CurriculumItem } from './course-modules';

const PACKAGE = 'M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z';

/** The plain line glyphs of the design's preview, on its 24px grid. */
const PATH: Readonly<Record<CurriculumItem['kind'], string>> = {
  link: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17',
  video:
    'M4 6.5h11a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5zM16.5 10.5l5-2.5v8l-5-2.5',
  coach: 'M12 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM5 20c1-3.5 3.6-5.5 7-5.5s6 2 7 5.5',
  roleplay: 'M4 5.5h10v7H8l-4 3zM14 9h6v8l-3-2h-5',
  lti: 'M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9',
  scorm: PACKAGE,
  cmi5: PACKAGE,
  other: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17z',
};

export function KindIcon({ kind }: Pick<CurriculumItem, 'kind'>): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATH[kind]} />
    </svg>
  );
}
