import type { SaveModulesBody, SavedItem } from '@open-lms/contracts';
import type { CourseModules, ShownContent } from '../app/_api/course-shape';
import { COURSE_ID } from './courses';

type Item = CourseModules['modules'][number]['items'][number];

const idOf = (group: number, place: number): string =>
  `${String(group).repeat(8)}-${String(group).repeat(4)}-4${String(group).repeat(3)}-8${String(
    group,
  ).repeat(3)}-${String(place).padStart(12, '0')}`;

export const moduleId = (place: number): string => idOf(5, place);
export const itemId = (place: number): string => idOf(6, place);

export const aPage = (name: string): ShownContent => ({
  kind: 'link',
  url: `https://learn.example.org/${name}`,
  completionRule: 'on_confirm',
});

/** An item of a course, a page unless a test passes something else. */
export function anItem(place: number, title: string, changes: Partial<Item> = {}): Item {
  return {
    id: itemId(place),
    title,
    description: null,
    content: aPage(String(place)),
    started: false,
    ...changes,
  };
}

/** Two modules: one with a page and a package, one with nothing in it. */
export function theModules(changes: Partial<CourseModules> = {}): CourseModules {
  return {
    courseId: COURSE_ID,
    revision: 4,
    canChange: true,
    modules: [
      {
        id: moduleId(1),
        title: 'The basics',
        items: [
          anItem(1, 'Why price comes up', { description: 'A short read.' }),
          anItem(2, 'Data safety', { content: { kind: 'scorm' } }),
        ],
      },
      { id: moduleId(2), title: 'Practice', items: [] },
    ],
    ...changes,
  };
}

const NOTHING: ShownContent = { kind: 'other' };

/** What the API answers to a save: everything has an id, and there is one revision more. */
export function savedModules({ revision, modules }: SaveModulesBody): CourseModules {
  let given = 100;
  const next = () => (given += 1);
  const stored = ({ id, title, description, content }: SavedItem): Item => ({
    id: id ?? itemId(next()),
    title: title ?? '',
    description: description ?? null,
    content: (content as ShownContent | undefined) ?? NOTHING,
    started: false,
  });
  return theModules({
    revision: revision + 1,
    modules: modules.map(({ id, title, items }) => ({
      id: id ?? moduleId(next()),
      title,
      items: items.map(stored),
    })),
  });
}
