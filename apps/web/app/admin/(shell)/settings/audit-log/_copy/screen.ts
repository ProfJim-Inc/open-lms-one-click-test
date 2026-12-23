import { AUDIT_LIMITS } from '@open-lms/contracts';

export const TITLE = 'Every change,';
export const TITLE_STRESS = 'newest first';
export const INTRO = 'Who changed what, and when. Records cannot be changed or deleted.';
export const CAPTION = 'Audit records';

export const ACTIONS_LABEL = 'Actions';
export const ALL_ACTIONS = 'All actions';
export const WHO_LABEL = 'Who made the change';
export const ALL_PEOPLE = 'All people';
export const MADE_BY = 'Made by';
export const DIRECTORY_SYNC = 'Directory sync';
export const ABOUT_LABEL = 'Changes made to';
export const TO_ANYONE = 'Made to anyone';
export const MADE_TO = 'Made to';
export const TIME_LABEL = 'Time';
export const TODAY = 'Today';
export const FIND_PERSON = 'Find a person';
export const FIND_FAILED = 'People could not be searched just now. Try again.';
export const CLEAR = 'Clear filters';
/** The person in the address could not be looked up, so their name is not known. */
export const SOMEONE = 'A person not found';

export const EXPORT = 'Export CSV';
export const EXPORT_PROBLEMS = {
  too_broad: `That is too much for one file. There are more than ${AUDIT_LIMITS.exportRows.toLocaleString('en-US')} records, or the search takes too long. Choose a shorter time, one kind of action, or one person.`,
  refused: 'You can no longer export these records. Reload the page to see why.',
  failed: 'The file could not be made just now. Try again.',
} as const;
export type ExportProblem = keyof typeof EXPORT_PROBLEMS;

export const PAGES = 'Pages of the audit log';
export const FIRST_PAGE = 'First page';
export const LOADING = 'Loading records.';
export const RECOVERED = 'That page link no longer works, so this is the first page.';
export const LAST_WEEK = 'Show the last 7 days';

/** How many this page shows. The API gives no total, so none is claimed. */
export const countText = (count: number): string =>
  count === 1 ? '1 record on this page' : `${count} records on this page`;

export function shownText(count: number): string {
  if (count === 0) {
    return 'No records to show.';
  }
  return count === 1 ? '1 record shown.' : `${count} records shown.`;
}

export const EMPTY = {
  filtered: { title: 'No records match', body: 'Try a longer time, or clear a filter.' },
  past: { title: 'No older records', body: 'This page is past the end of the log.' },
  none: {
    title: 'Nothing recorded yet',
    body: 'Changes to people, roles and groups are listed here.',
  },
} as const;

export const TOO_BROAD = 'That search takes too long';
const STOPPED = 'It was stopped so the log stays fast for everyone.';
export const TOO_BROAD_LONG = `${STOPPED} Choose a shorter time, one kind of action, or one person.`;
export const TOO_BROAD_SHORT = `${STOPPED} Choose one day, one kind of action, or one person.`;
