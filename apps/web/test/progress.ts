import type {
  LearningFigures,
  LearningSummary,
  ReportCourse,
  UnitProgress,
} from '@open-lms/contracts';
import { COURSE_ID } from './courses';

export const FIGURES: LearningFigures = {
  activeLearners: { last7Days: 46, last30Days: 118 },
  enrolled: 3912,
  completed: 97,
  completion: { completed: 60, enrolments: 122, rate: 60 / 122 },
};

const AS_OF = '2026-12-22T10:00:00.000Z';

/** The learning summary as an admin gets it, changed by what a test passes. */
export const aSummary = (changes: Partial<LearningSummary> = {}): LearningSummary => ({
  asOf: AS_OF,
  period: { days: 30, from: '2026-11-22T10:00:00.000Z', to: AS_OF },
  covers: { units: 'all' },
  unit: null,
  figures: FIGURES,
  previous: { enrolled: 3000, completed: 100 },
  daily: [
    { to: '2026-12-21T10:00:00.000Z', enrolled: 3900, completed: 90 },
    { to: AS_OF, enrolled: 12, completed: 7 },
  ],
  ...changes,
});

export const TEAM_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
export const aTeam = (changes: Partial<UnitProgress> = {}): UnitProgress => ({
  id: TEAM_ID,
  name: 'Sales',
  path: [],
  enrolments: 40,
  completed: 30,
  ...changes,
});

export const aReportCourse = (changes: Partial<ReportCourse> = {}): ReportCourse => ({
  id: COURSE_ID,
  title: 'Handling price objections',
  published: true,
  learners: 50,
  completed: 42,
  ...changes,
});
