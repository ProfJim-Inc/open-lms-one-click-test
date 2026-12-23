// The learning paths each learner of the mock starts on. The courses are those of courses.ts.
import { BUSY_COURSES, busyCourseId, COURSE_IDS } from './courses.ts';
import { MODULE_COURSES } from './module-courses.ts';
import type { PersonKey } from './personas.ts';

export interface MockPath {
  id: string;
  title: string;
  description: string | null;
  courseIds: string[];
  assignedAt: string;
  dueAt: string | null;
}

const DAY_MS = 86_400_000;
const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString();

export const MY_PATHS = {
  late: '9a9a9a9a-0000-4000-8000-000000000001',
  month: '9a9a9a9a-0000-4000-8000-000000000002',
  long: '9a9a9a9a-0000-4000-8000-000000000003',
  modules: '9a9a9a9a-0000-4000-8000-000000000004',
  drafts: '9a9a9a9a-0000-4000-8000-000000000005',
} as const;

const ASSIGNED_DAYS_AGO = 20;
const LATE_BY_DAYS = 3;
const DUE_IN_DAYS = 16;

const onPaths = (): MockPath[] => [
  {
    id: MY_PATHS.late,
    title: 'Safe on site',
    description: null,
    courseIds: [COURSE_IDS.height, COURSE_IDS.dataProtection],
    assignedAt: daysFromNow(-ASSIGNED_DAYS_AGO),
    dueAt: daysFromNow(-LATE_BY_DAYS),
  },
  {
    id: MY_PATHS.month,
    title: 'Your first month',
    description: 'What everyone learns in the first weeks.',
    courseIds: [
      COURSE_IDS.induction,
      COURSE_IDS.fire,
      COURSE_IDS.lifting,
      COURSE_IDS.conduct,
      COURSE_IDS.handbook,
    ],
    assignedAt: daysFromNow(-ASSIGNED_DAYS_AGO),
    dueAt: daysFromNow(DUE_IN_DAYS),
  },
  {
    id: MY_PATHS.drafts,
    title: 'Lifting and carrying',
    description: null,
    courseIds: [COURSE_IDS.manualHandling],
    assignedAt: daysFromNow(-ASSIGNED_DAYS_AGO),
    dueAt: daysFromNow(-LATE_BY_DAYS),
  },
];

const onALongPath = (): MockPath[] => [
  {
    id: MY_PATHS.long,
    title: `All about ${'Donaudampfschifffahrtsgesellschaft'.repeat(3)}`,
    description: null,
    courseIds: Array.from({ length: BUSY_COURSES }, (_unused, index) => busyCourseId(index + 1)),
    assignedAt: daysFromNow(-ASSIGNED_DAYS_AGO),
    dueAt: null,
  },
];

const onModules = (): MockPath[] => [
  {
    id: MY_PATHS.modules,
    title: 'Your first week',
    description: null,
    courseIds: [MODULE_COURSES.onSite, MODULE_COURSES.single],
    assignedAt: daysFromNow(-ASSIGNED_DAYS_AGO),
    dueAt: daysFromNow(-LATE_BY_DAYS),
  },
];

const STARTS: Partial<Record<PersonKey, () => MockPath[]>> = {
  'path-learner': onPaths,
  'long-path-learner': onALongPath,
  'modules-path-learner': onModules,
};

/** The paths this person is on when a test starts. Each call gives a fresh copy. */
export const pathsOf = (person: PersonKey): MockPath[] => STARTS[person]?.() ?? [];
