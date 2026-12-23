import type { PersonStatus } from '@open-lms/contracts';
import type { LozengeTone } from '@open-lms/maker-ui';
import {
  problemCopy as sharedCopy,
  type ListProblem,
  type ProblemCopy,
} from '../../../_list/problem';

/** The section, as breadcrumbs and the line over the heading name it. */
export const PEOPLE_TITLE = 'People';
export const PEOPLE_HEADING = 'Your people';
export const PEOPLE_INTRO = 'Everyone in your organisation.';
export const TEAMS_PEOPLE_INTRO = 'The people in the teams you manage.';

export interface StatusCopy {
  label: string;
  tone: LozengeTone;
  /** One line on what the status means for the person. */
  meaning: string;
}

export const STATUS_COPY: Readonly<Record<PersonStatus, StatusCopy>> = {
  invited: {
    label: 'Added',
    tone: 'info',
    meaning: 'Has not signed in yet.',
  },
  active: { label: 'Active', tone: 'success', meaning: 'Can sign in.' },
  deactivated: {
    label: 'Deactivated',
    tone: 'neutral',
    meaning: 'Cannot sign in. Their history is kept.',
  },
};

/**
 * To go with the status in a team, a group or a role, where "Added" alone would read as added to
 * that. Null for a status that says it all.
 */
export const statusNote = (status: PersonStatus): string | null =>
  status === 'invited' ? STATUS_COPY.invited.meaning : null;

/** The status where there is room for one line only, for the same reason not "Added". */
export const statusLine = (status: PersonStatus): string =>
  status === 'invited' ? 'Not signed in yet' : STATUS_COPY[status].label;

export const NO_TEAM = 'No team';
/** Teams a person is in: "Sales, Support and 2 more". */
export function teamsLine({ names, more }: { names: readonly string[]; more: number }): string {
  if (names.length === 0) {
    return NO_TEAM;
  }
  return `${names.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
}

export const NO_COURSES = 'No courses';
export const COURSES_DONE = 'courses done';
export const LAST_ACTIVE = 'Last active';
export const STATUS = 'Status';
/** Never opened a course. They may well have signed in. */
export const NOT_STARTED = 'Not started';

/** The name to show for a person: their own, else their email. */
export const nameOf = (person: { name: string | null; email: string }): string =>
  person.name ?? person.email;

export type { ProblemAction, ProblemCopy } from '../../../_list/problem';

/** The words for a list, or a person, that could not be loaded. */
export const problemCopy = (problem: ListProblem): ProblemCopy => sharedCopy(problem, 'people');
