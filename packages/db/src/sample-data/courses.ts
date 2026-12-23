import { type courses as coursesTable, type enrolments as enrolmentsTable } from '../schema.js';
import { chance, daysBefore, MIN_PEOPLE, pick, type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';
import { addedDaysAgo, hasLeft, hasSignedIn } from './people.js';

type NewCourse = typeof coursesTable.$inferInsert;
type NewEnrolment = typeof enrolmentsTable.$inferInsert;

/** `everyone`: all but a few are enrolled. `some`: about four in ten. `nobody`: no enrolments. */
type Reach = 'everyone' | 'some' | 'nobody';

const CORE: readonly (readonly [title: string, published: boolean, reach: Reach])[] = [
  ['Welcome to the company', true, 'everyone'],
  ['Fire safety basics', true, 'some'],
  ['Data protection essentials', true, 'some'],
  ['Manual handling', true, 'some'],
  ['Giving useful feedback', true, 'some'],
  // Published, and nobody has been enrolled yet.
  ['Food hygiene level 1', true, 'nobody'],
  // A draft that was never published.
  ['Leading a team', false, 'nobody'],
  // Withdrawn: no longer published, with the enrolments it had.
  ['Lone working', false, 'some'],
];
/** Enrolled in every course that takes enrolments. */
export const ENROLLED_IN_ALL = 8;
// Past the first 50 people, one more published course for every 2,000.
const PEOPLE_PER_EXTRA_COURSE = 2000;
// Reserved for examples, and it opens: a published course must have something to open.
export const PAGE = 'https://example.com/';
const SLOTS = 16;

const extraCourses = (people: number): number => Math.floor(people / PEOPLE_PER_EXTRA_COURSE);

export function* courses({ people, today }: SampleOptions): Generator<NewCourse> {
  const total = CORE.length + extraCourses(people);
  for (let index = 0; index < total; index += 1) {
    const [title, published] = CORE[index] ?? [`Refresher ${index - CORE.length + 1}`, true];
    const createdAt = daysBefore(today, 190 - (index % 10));
    yield {
      id: sampleId('course', index),
      organisationId: SAMPLE_ORGANISATION_ID,
      title,
      published,
      kind: 'link',
      contentUrl: PAGE,
      completionRule: 'on_confirm',
      createdAt,
      updatedAt: createdAt,
    };
  }
}

/** One person in ten has not been enrolled in anything. */
const hasNoEnrolments = (person: number): boolean => person % 10 === 9;

function isEnrolled(person: number, course: number, people: number): boolean {
  if (hasNoEnrolments(person)) {
    return false;
  }
  if (course >= CORE.length) {
    // Never the first 50, who stay as they are however many people are made.
    const taken = course - CORE.length === person % Math.max(1, extraCourses(people));
    return person >= MIN_PEOPLE && taken;
  }
  const reach = CORE[course][2];
  if (reach === 'nobody') {
    return false;
  }
  return reach === 'everyone' || person === ENROLLED_IN_ALL || chance(person, 10 + course, 40);
}

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// Someone who left was enrolled, and finished if they did, in their first days: before leaving.
// Everyone else was enrolled at any time since they were added, and finished up to a month later.
function enrolment(person: number, course: number, today: Date): NewEnrolment {
  const slot = person * SLOTS + Math.min(course, SLOTS - 1);
  const added = addedDaysAgo(person);
  const left = hasLeft(person);
  const daysAgo = left ? added - 1 - pick(slot, 20, 4) : 1 + pick(slot, 20, added - 1);
  // In the evening, so it is after the person was added even when that was the day before.
  const createdAt = daysBefore(today, daysAgo, 18 * 60 + pick(slot, 21, 180));
  const finished = hasSignedIn(person) && chance(slot, 22, 60);
  const took = Math.min(pick(slot, 23, left ? 3 : 30), daysAgo - 1);
  return {
    id: sampleId('enrolment', slot),
    userId: sampleId('person', person),
    courseId: sampleId('course', course),
    organisationId: SAMPLE_ORGANISATION_ID,
    // The same evening when it took no days, and never as late as today.
    completedAt: finished ? new Date(createdAt.getTime() + took * DAY + 45 * MINUTE) : null,
    createdAt,
  };
}

export function* enrolments({ people, today }: SampleOptions): Generator<NewEnrolment> {
  const total = CORE.length + extraCourses(people);
  for (let person = 0; person < people; person += 1) {
    for (let course = 0; course < total; course += 1) {
      if (isEnrolled(person, course, people)) {
        yield enrolment(person, course, today);
      }
    }
  }
}
