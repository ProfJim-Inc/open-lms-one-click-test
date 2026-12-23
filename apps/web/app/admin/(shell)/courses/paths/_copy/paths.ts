import type { DueDate, PathReport } from '@open-lms/contracts';
import { readableDate } from '../../_course/model';

export const PATHS_COPY = {
  title: 'Learning paths',
  intro: 'Courses in a set order, with a due date if you want one.',
  what: 'A learning path is a set of courses people take in order, with a due date if you want one.',
  reportIntro: 'How far people are on each path, and who is late.',
  rows: 'learning paths',
  one: 'Learning path',
  create: 'New path',
  search: 'Search learning paths by name',
  searchHint: 'Search learning paths',
  pages: 'Pages of learning paths',
  emptyTitle: 'No learning paths yet',
  emptyBody: 'Make a path, add courses to it, then assign it to people.',
  emptyReportBody: 'A path shows here once someone you can see has it.',
  noMatchTitle: 'No learning paths match',
  noMatchBody: 'Try other words, or clear the search.',
  clear: 'Clear search',
  recovered: 'That page of the list no longer exists, so this is the first page.',
  refusedSearch:
    'That search is too long, so every learning path is shown. Search with up to 100 characters.',
  missingTitle: 'This learning path does not exist',
  missingBody: 'It may have been deleted, or the address may be wrong.',
  back: 'Back to learning paths',
} as const;

export const coursesText = (count: number): string => {
  if (count === 0) {
    return 'No courses yet';
  }
  return count === 1 ? '1 course' : `${count} courses`;
};

export const pathsOnPage = (count: number): string =>
  count === 1 ? '1 learning path on this page' : `${count} learning paths on this page`;

export const changedText = (iso: string): string => `Changed ${readableDate(iso)}`;

export const daysText = (days: number): string => (days === 1 ? '1 day' : `${days} days`);

/** When people have to be done, as the row of an assignment says it. */
export function dueText(due: DueDate): string {
  switch (due.kind) {
    case 'fixed':
      return `Due ${readableDate(due.at)}`;
    case 'relative':
      return `Due ${daysText(due.days)} after each person gets it`;
    default:
      return 'No due date';
  }
}

/** How the people on a path are doing, in one line. */
export function standingText({ learners, completed, overdue }: PathReport): string {
  if (learners === 0) {
    return 'Nobody has this path yet.';
  }
  const people = learners === 1 ? '1 person' : `${learners} people`;
  return `${people}, ${completed} completed, ${overdue} overdue.`;
}
