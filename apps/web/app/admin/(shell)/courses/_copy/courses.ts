import type { LozengeTone } from '@open-lms/maker-ui';
import type { ShownKind } from '../../../../_api/course-shape';
import type { CourseCard, CourseState } from '../_course/model';
import type { ListProblem } from '../_list/load';
import { hiddenText } from './hidden';

export const COURSES_TITLE = 'Your courses';
export const PROGRESS_TITLE = 'How learning is going';
export const COURSES_INTRO = 'Every course in your organisation, published or not.';
export const PROGRESS_INTRO = 'Choose a course to see who is enrolled and how far they are.';
export const NEW_COURSE = 'New course';
export const REPORT_TITLE = 'Progress report';
/** Names a course in a question when the API did not give its title. */
export const THIS_COURSE = 'this course';
export const PROGRESS_INTRO_ONE = 'How far each person is in this course.';

const KIND_LABEL: Readonly<Partial<Record<ShownKind, string>>> = {
  link: 'Web page',
  video: 'Video',
  coach: 'Coach',
  roleplay: 'Roleplay',
  lti: 'Outside tool',
  scorm: 'SCORM package',
  cmi5: 'cmi5 package',
};
export const NO_CONTENT_LABEL = 'No content yet';

/** A type newer than this page is only told apart from the ones it knows. */
const OTHER_LABEL = 'Another type';

export const kindLabel = (kind: ShownKind | null): string =>
  kind === null ? NO_CONTENT_LABEL : (KIND_LABEL[kind] ?? OTHER_LABEL);

const modulesText = (count: number): string => (count === 1 ? '1 module' : `${count} modules`);

/** What a course is, in a word or two: how many modules it has, or the type of what it opens. */
export const typeLabel = ({ kind, modules }: Pick<CourseCard, 'kind' | 'modules'>): string =>
  modules ? modulesText(modules) : kindLabel(kind);

export interface StateCopy {
  label: string;
  tone: LozengeTone;
  /** One line on what it means, and what to do next when something is missing. */
  meaning: string;
}

export const STATE_COPY: Readonly<Record<CourseState, StateCopy>> = {
  published: {
    label: 'Published',
    tone: 'success',
    meaning: 'Enrolled learners can open it.',
  },
  ready: {
    label: 'Draft',
    tone: 'neutral',
    meaning: 'Learners cannot open it yet. Publish it when it is ready.',
  },
  needs_length: {
    label: 'Draft',
    tone: 'warning',
    meaning: 'Add the length of each video before you publish it.',
  },
  no_content: {
    label: 'Draft',
    tone: 'warning',
    meaning:
      'This course has nothing to open yet. Add a link, a video or a package before you publish it.',
  },
};

const counted = (count: number, one: string): string => `${count} ${count === 1 ? one : `${one}s`}`;

/** What a live course holds: "3 modules, 6 items". */
export const holdsText = ({ modules, items }: { modules: number; items: number }): string =>
  `${counted(modules, 'module')}, ${counted(items, 'item')}`;

/** The line under a course's name where its type and state share it. */
export const metaText = (course: CourseCard): string => {
  const type = course.changed === null ? null : typeLabel(course);
  const parts = [type, STATE_COPY[course.state].label, hiddenText(course)];
  return parts.filter((part) => part !== null).join(' • ');
};

/** Under a course's name on its card: its type across from its state, then who does not see it. */
export const cardText = (course: CourseCard) => ({
  label: course.changed === null ? undefined : typeLabel(course),
  meta: STATE_COPY[course.state].label,
  note: hiddenText(course) ?? undefined,
});

export const STATUS_OPTIONS = [
  { value: 'all', label: 'Any status' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
] as const;

export const TYPE_OPTIONS = [
  { value: 'all', label: 'Any type' },
  { value: 'link', label: 'Web page' },
  { value: 'video', label: 'Video' },
  { value: 'coach', label: 'Coach' },
  { value: 'roleplay', label: 'Roleplay' },
  { value: 'lti', label: 'Outside tool' },
  { value: 'scorm', label: 'SCORM' },
  { value: 'cmi5', label: 'cmi5' },
] as const;

export const LOOK_OPTIONS = [
  { value: 'cards', label: 'Cards' },
  { value: 'list', label: 'List' },
] as const;

export const LIST_COPY = {
  search: 'Search courses by title',
  searchHint: 'Search courses',
  look: 'Show courses as',
  status: 'Status',
  type: 'Type',
  grid: 'Courses',
  category: 'Category',
  allCategories: 'All',
  noCategory: 'Other courses',
  seeAll: 'See all',
  filters: 'Filters',
  done: 'Done',
  pages: 'Pages of courses',
  emptyTitle: 'No courses yet',
  emptyBody: 'Add a course from a link, a video or a package, and it shows here.',
  emptyReportBody: 'Courses show here once someone adds them.',
  noMatchTitle: 'No courses match',
  noMatchBody: 'Try other words, or clear the search and filters.',
  clear: 'Clear search and filters',
  recovered: 'That page of the list no longer exists, so this is the first page.',
  refusedSearch:
    'That search is too long, so every course is shown. Search with up to 100 characters.',
} as const;

export const sectionCount = (count: number): string =>
  count === 1 ? '1 course' : `${count} courses`;

export const countText = (count: number): string =>
  count === 1 ? '1 course on this page' : `${count} courses on this page`;

export interface ProblemCopy {
  title: string;
  body: string;
  action: 'retry' | 'clear';
}

export function problemCopy(problem: ListProblem): ProblemCopy {
  switch (problem.kind) {
    case 'session':
      return {
        title: 'Your session has changed',
        body: 'Reload the page to sign in again.',
        action: 'retry',
      };
    case 'forbidden':
      return {
        title: 'You cannot see courses',
        body: 'Your roles changed since this page was opened. Reload to see what you can do.',
        action: 'retry',
      };
    case 'search':
      return {
        title: 'That search could not be run',
        body: 'Clear the search and filters, then try again.',
        action: 'clear',
      };
    case 'unavailable':
      return {
        title: 'The LMS could not be reached',
        body: 'Check your connection, then try again.',
        action: 'retry',
      };
    default:
      return {
        title: 'Courses could not be shown',
        body: 'Something went wrong on our side. Try again, and share the reference if it keeps happening.',
        action: 'retry',
      };
  }
}

export const PUBLISH_COPY = {
  /** From a draft's page to its last step, in the words of the steps. */
  toPublish: 'Next: preview',
  unpublish: 'Unpublish',
  unpublishTitle: 'Unpublish this course?',
  unpublishBody:
    'Learners can no longer open it. What they did so far is kept, and comes back when you publish it again.',
  unpublished: 'Unpublished. Learners can no longer open it.',
} as const;

export const LIVE_COPY = {
  eyebrow: 'Published',
  title: 'Your course is live',
  canEnrol: 'Assign it to people and share the link with them. They can open it right away.',
  readOnly: 'People who are enrolled can open it right away.',
  enrol: 'Assign people',
  link: 'Link for learners',
  copyLink: 'Copy link',
  copied: 'Link copied',
  open: 'Open the course page',
  back: 'Back to courses',
} as const;

export const MARK_COPY = {
  added: 'Course saved as a draft. Publish it when it is ready for learners.',
  kept: 'The course is saved as a draft, but it could not be published. Try again.',
  changed: 'Changes saved.',
} as const;

export const MISSING_COPY = {
  title: 'This course does not exist',
  body: 'It may have been deleted, or the address may be wrong.',
  back: 'Back to courses',
} as const;
