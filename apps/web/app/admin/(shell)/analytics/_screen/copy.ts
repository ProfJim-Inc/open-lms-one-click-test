import type { PeriodDays } from './address';
import { LOW_PERCENT } from './numbers';

export const EYEBROW = 'Admin · Analytics';
export const TITLE = 'Analytics';
export const FOR_EVERYONE = 'How learning is going, across every team.';
export const FOR_TEAMS = 'How learning is going in the teams you manage.';

export const PERIOD = 'Period';
export const PERIODS: readonly { value: PeriodDays; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
];

export const forTeam = (name: string): string => `How learning is going in ${name}.`;

export const TEAM = 'Team';
export const EVERY_TEAM = 'All teams';
export const CHOSEN_TEAM = 'Chosen team';
export const TEAM_SEARCH = 'Search teams';
export const TEAMS_FAILED = 'The teams could not be loaded. Try again.';
export const EXPORT = 'Export';

export const NOTICES = {
  teamGone: 'That team is gone, or you cannot see it, so every team you can see is shown.',
  exportFailed: 'The file could not be made. Nothing is lost. Try again in a minute.',
} as const;

export const FIGURES = 'Learning in numbers';
export const LOW_NOTE = `Gold is under ${LOW_PERCENT}%`;

export const ACTIVITY = {
  title: 'Learning activity',
  day: 'Day',
  daysEnd: (time: string) => `Days end at ${time} UTC`,
  series: [
    { key: 'completed', label: 'Completed' },
    { key: 'enrolled', label: 'Enrolled' },
  ],
  none: 'No one enrolled or finished a course in these days.',
} as const;

export const TEAMS = {
  title: 'Completion by team',
  list: 'Teams',
  more: 'These are the first teams by name. Find any other in the team filter above.',
} as const;

export const COURSES = {
  title: 'Completion by course',
  list: 'Courses',
  pages: 'Pages of courses',
  search: 'Search courses by title',
  searchHint: 'Search courses',
  loading: 'Loading courses.',
  recovered: 'That page link no longer works, so this is the first page.',
  refusedSearch:
    'That search could not be run, so every course is shown. A search can be up to 100 characters.',
} as const;

const coursesText = (count: number): string => (count === 1 ? '1 course' : `${count} courses`);
export const onPageText = (count: number): string => `${coursesText(count)} on this page`;
export const shownText = (count: number): string => `${coursesText(count)} shown.`;

export const EMPTY = {
  none: {
    title: 'No courses yet',
    body: 'Courses show here once someone adds them.',
    action: null,
  },
  noMatch: {
    title: 'No courses match',
    body: 'Try other words, or clear the search.',
    action: 'Clear search',
  },
  past: {
    title: 'No more courses',
    body: 'This page is past the end of the list.',
    action: 'Go to the first page',
  },
} as const;
