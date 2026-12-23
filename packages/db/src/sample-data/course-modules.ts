import {
  type courseItems as itemsTable,
  type courseModules as modulesTable,
  type courses as coursesTable,
} from '../schema.js';
import { daysBefore, type SampleOptions } from './context.js';
import { PAGE } from './courses.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';

// Far past the courses there is one more of for every so many people.
const COURSE_ID = sampleId('course', 0xffff);
const MADE_DAYS_AGO = 185;

const MODULES: readonly (readonly [title: string, items: readonly string[]])[] = [
  ['Before your first call', ['Who our customers are', 'What we sell']],
  ['The first call', ['Asking good questions', 'Writing down what you heard']],
  ['Closing', ['Talking about price', 'What happens after yes']],
];

const owned = { organisationId: SAMPLE_ORGANISATION_ID, courseId: COURSE_ID };

const madeOn = (today: Date) => {
  const createdAt = daysBefore(today, MADE_DAYS_AGO);
  return { createdAt, updatedAt: createdAt };
};

/** The one course made of modules. Published, and nobody is enrolled in it yet. */
export const modularCourse = ({ today }: SampleOptions): (typeof coursesTable.$inferInsert)[] => [
  {
    id: COURSE_ID,
    organisationId: SAMPLE_ORGANISATION_ID,
    title: 'Sales onboarding',
    published: true,
    hasModules: true,
    ...madeOn(today),
  },
];

export const courseModules = ({ today }: SampleOptions): (typeof modulesTable.$inferInsert)[] =>
  MODULES.map(([title], position) => ({
    ...owned,
    id: sampleId('module', position),
    title,
    position,
    ...madeOn(today),
  }));

export const courseItems = ({ today }: SampleOptions): (typeof itemsTable.$inferInsert)[] =>
  MODULES.flatMap(([, titles], module) =>
    titles.map((title, position) => ({
      ...owned,
      id: sampleId('item', module * 10 + position),
      moduleId: sampleId('module', module),
      title,
      position,
      kind: 'link' as const,
      contentUrl: PAGE,
      completionRule: 'on_confirm' as const,
      ...madeOn(today),
    })),
  );
