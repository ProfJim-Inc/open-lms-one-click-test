// The courses made of modules the mock organisation starts with, by the id of their course.
import type { CourseContent, CourseItem, CourseModule } from '@open-lms/contracts';
import { COURSES } from './courses-data.ts';

export const MANY_MODULES = 50;
/** What the course the journeys change is made of. */
export const DIVIDED = {
  basics: 'The basics',
  practice: 'Practice',
  welcome: 'Welcome to the team',
  tour: 'A tour of the product',
  lab: 'The product lab',
} as const;

const idOf = (prefix: string, place: number): string =>
  `${prefix.repeat(4)}-${prefix.repeat(2)}-4${prefix.repeat(2).slice(1)}-8${prefix
    .repeat(2)
    .slice(1)}-${String(place).padStart(12, '0')}`;
const page = (slug: string): CourseContent => ({
  kind: 'link',
  url: `https://learn.example.org/${slug}`,
  completionRule: 'on_confirm',
});
const item = (place: number, title: string, given: Partial<CourseItem> = {}): CourseItem => ({
  id: idOf('77', place),
  title,
  description: null,
  content: page(`item-${place}`),
  started: false,
  ...given,
});

const TOUR: CourseContent = {
  kind: 'video',
  url: 'https://media.example.org/tour.mp4',
  file: null,
  durationSeconds: 240,
  completionPercent: 90,
};
const LONG = 'Donaudampfschifffahrtsgesellschaft'.repeat(3);

const divided = (): CourseModule[] => [
  {
    id: idOf('66', 1),
    title: DIVIDED.basics,
    items: [
      item(1, DIVIDED.welcome, { description: 'What this course covers.', started: true }),
      item(2, DIVIDED.tour, { content: TOUR }),
    ],
  },
  {
    id: idOf('66', 2),
    title: DIVIDED.practice,
    items: [item(3, DIVIDED.lab, { content: { kind: 'scorm' } })],
  },
];

/** As many modules as a course holds: the first with long names, the last with nothing in it. */
const many = (): CourseModule[] =>
  Array.from({ length: MANY_MODULES }, (_unused, at) => ({
    id: idOf('88', at + 1),
    title: at === 0 ? `Handling ${LONG}` : `Part ${at + 1}`,
    items:
      at === MANY_MODULES - 1
        ? []
        : [
            item(1000 + at, at === 0 ? `Why ${LONG}` : `Page ${at + 1}`, {
              description: at === 0 ? `About ${LONG}, and what to say.` : null,
            }),
          ],
  }));

export const seedModules = (): Record<string, CourseModule[]> => ({
  [COURSES.divided]: divided(),
  [COURSES.manyModules]: many(),
});
