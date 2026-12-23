// The learning paths the mock organisation starts with. Every test gets its own copy.
import type { Assignment, DueDate } from '@open-lms/contracts';
import { COURSES } from './courses-data.ts';
import { GROUP_FIXTURES } from './groups-data.ts';
import { UNITS } from './org-tree-data.ts';
import { FIXTURES } from './people-data.ts';

export interface StoredPath {
  id: string;
  title: string;
  description: string | null;
  courseIds: string[];
  createdAt: string;
  updatedAt: string;
}

const DAY_MS = 86_400_000;
/** Counted from the moment a test starts, so "overdue" stays true. */
export const daysFromNow = (days: number): string =>
  new Date(Date.now() + days * DAY_MS).toISOString();

const MADE = '2026-11-16T09:00:00.000Z';
const idOf = (index: number): string =>
  `77777777-7777-4777-8777-${String(index).padStart(12, '0')}`;

/** Paths the journeys open by id. */
export const PATHS = {
  sales: idOf(1),
  leading: idOf(2),
  empty: idOf(3),
  crowded: idOf(4),
  longName: idOf(5),
} as const;
export const CROWDED_COURSES = 30;

const partOf = (index: number): string =>
  `33333333-3333-4333-8333-${String(index).padStart(12, '0')}`;
const LONG_NAME = `Everything about ${'Donaudampfschifffahrtsgesellschaft'.repeat(3)} in order`;

const path = (given: Pick<StoredPath, 'id' | 'title'> & Partial<StoredPath>): StoredPath => ({
  description: null,
  courseIds: [],
  createdAt: MADE,
  updatedAt: MADE,
  ...given,
});

const TOPICS = ['Onboarding', 'Safety', 'Support', 'Finance'];
const TEAMS = ['Accra', 'Cairo', 'Lagos', 'Lima', 'Oslo', 'Pune'];
const FIRST_OTHER = 100;

// Enough others for a second page of the list.
const others = (): StoredPath[] =>
  TOPICS.flatMap((topic, row) =>
    TEAMS.map((town, column) => {
      const index = row * TEAMS.length + column;
      return path({
        id: idOf(FIRST_OTHER + index),
        title: `${topic} in ${town}`,
        courseIds: Array.from({ length: 1 + (index % TEAMS.length) }, (_, n) => partOf(index + n)),
      });
    }),
  );

export const seedPaths = (): StoredPath[] => [
  path({
    id: PATHS.sales,
    title: 'Selling with confidence',
    description: 'From the first call to a signed contract, one step at a time.',
    courseIds: [COURSES.link, COURSES.watched, COURSES.draft, COURSES.crowded, COURSES.coach],
  }),
  path({
    id: PATHS.leading,
    title: 'Leading a team',
    description: 'For people who manage others for the first time.',
    courseIds: [COURSES.coach, COURSES.packaged, COURSES.crowded],
  }),
  path({ id: PATHS.empty, title: 'Starting in the warehouse' }),
  path({
    id: PATHS.crowded,
    title: 'All we know',
    courseIds: Array.from({ length: CROWDED_COURSES }, (_unused, index) => partOf(index)),
  }),
  path({ id: PATHS.longName, title: LONG_NAME, courseIds: [COURSES.longTitle, COURSES.link] }),
  ...others(),
];

const assignment = (
  index: number,
  pathId: string,
  target: Assignment['target'],
  due: DueDate,
): Assignment => ({
  id: `88888888-8888-4888-8888-${String(index).padStart(12, '0')}`,
  pathId,
  target,
  due,
  createdAt: daysFromNow(-20 - index),
});

const TWO_WEEKS = 14;
const A_MONTH = 30;

/** Two groups, a team and a person have the sales path; some of them are late. */
export const seedAssignments = (): Assignment[] => [
  assignment(
    4,
    PATHS.sales,
    { kind: 'group', groupId: GROUP_FIXTURES.byHand, name: 'Book club' },
    { kind: 'relative', days: TWO_WEEKS },
  ),
  assignment(
    3,
    PATHS.sales,
    { kind: 'unit', orgUnitId: UNITS.engineering, includeDescendants: true, name: 'Engineering' },
    { kind: 'fixed', at: daysFromNow(A_MONTH) },
  ),
  assignment(
    2,
    PATHS.sales,
    { kind: 'person', userId: FIXTURES.invited, name: 'Ben Carter' },
    { kind: 'none' },
  ),
  assignment(1, PATHS.crowded, { kind: 'organisation' }, { kind: 'relative', days: 10 }),
];
