import type { LearningSummary, ReportCourse, UnitProgress } from '@open-lms/contracts';
import { percentOf } from '../_screen/numbers';
import type { Cell } from './csv';

export interface Exported {
  summary: LearningSummary;
  teams: readonly UnitProgress[];
  courses: readonly ReportCourse[];
}

const HEAD = ['Counted', 'Name', 'Enrolled', 'Completed', 'Completion rate (%)'];
const DATE_LENGTH = 'YYYY-MM-DD'.length;
const TIME_LENGTH = 'YYYY-MM-DDTHH:MM'.length;
const dateOf = (moment: string): string => moment.slice(0, DATE_LENGTH);

/** With its time: a day ends when the numbers were read, so two files of one date can differ. */
const dayOf = (to: string): string =>
  `24 hours to ${to.slice(0, TIME_LENGTH).replace('T', ' ')} UTC`;

const standing = (counted: string, name: string, enrolled: number, completed: number): Cell[] => [
  counted,
  name,
  enrolled,
  completed,
  percentOf(completed, enrolled),
];

/** The page's numbers as one table. The first column says over which time a row counts. */
export function rowsOf({ summary, teams, courses }: Exported): Cell[][] {
  const { period, figures, previous, daily, unit } = summary;
  const whose = unit?.name ?? (summary.covers.units === 'all' ? 'All teams' : 'Your teams');
  const { enrolments, completed } = figures.completion;
  const level = unit ? 'Now, by team right under it' : 'Now, by team at the top';
  return [
    HEAD,
    [`Last ${period.days} days`, whose, figures.enrolled, figures.completed, null],
    [`The ${period.days} days before`, whose, previous.enrolled, previous.completed, null],
    standing('Now', whose, enrolments, completed),
    ...teams.map((team) => standing(level, team.name, team.enrolments, team.completed)),
    ...courses.map((course) =>
      standing('Now, by course', course.title, course.learners, course.completed),
    ),
    ...daily.map((day): Cell[] => ['By day', dayOf(day.to), day.enrolled, day.completed, null]),
  ];
}

export const fileNameOf = ({ asOf, period }: LearningSummary): string =>
  `learning-${period.days}-days-${dateOf(asOf)}.csv`;
