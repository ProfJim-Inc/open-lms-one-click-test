// The courses the mock organisation starts with. Every test gets its own copy (see admin-courses.ts).
import type { Course, LearnerProgress, Person } from '@open-lms/contracts';
import { PICTURE_PATH } from './media.ts';
import { MOCK_API_PORT } from './personas.ts';

const ADDED = '2026-11-02T10:00:00.000Z';
const ACTIVE = '2026-12-01T15:30:00.000Z';
const THIRD = 3;
const WATCHED_SECONDS = 610;

/** Courses the journeys open by id. */
export const COURSES = {
  link: '33333333-3333-4333-8333-333333333301',
  draft: '33333333-3333-4333-8333-333333333302',
  noLength: '33333333-3333-4333-8333-333333333303',
  empty: '33333333-3333-4333-8333-333333333304',
  crowded: '33333333-3333-4333-8333-333333333305',
  longTitle: '33333333-3333-4333-8333-333333333306',
  watched: '33333333-3333-4333-8333-333333333307',
  coach: '33333333-3333-4333-8333-333333333308',
  packaged: '33333333-3333-4333-8333-333333333309',
  other: '33333333-3333-4333-8333-333333333310',
  roleplay: '33333333-3333-4333-8333-333333333311',
  planner: '33333333-3333-4333-8333-333333333312',
  divided: '33333333-3333-4333-8333-333333333313',
  manyModules: '33333333-3333-4333-8333-333333333314',
  uploaded: '33333333-3333-4333-8333-333333333315',
} as const;
export const CROWD = 120;
/** The one course with a picture of its own, and where the mock serves that picture. */
export const PICTURED = { id: COURSES.watched, title: 'Closing a sale' } as const;
export const OWN_PICTURE = `http://localhost:${MOCK_API_PORT}${PICTURE_PATH}`;

const LONG_TITLE = `Handling ${'Donaudampfschifffahrtsgesellschaft'.repeat(3)} questions`;
const link = (slug: string): Course['content'] => ({
  kind: 'link',
  url: `https://learn.example.org/${slug}`,
  completionRule: 'on_confirm',
});
const video = (slug: string, durationSeconds: number | null): Course['content'] => ({
  kind: 'video',
  url: `https://media.example.org/${slug}.mp4`,
  file: null,
  durationSeconds,
  completionPercent: 90,
});

function course(given: Partial<Course> & Pick<Course, 'id' | 'title'>): Course {
  return {
    description: null,
    category: null,
    published: true,
    content: link('course'),
    thumbnailUrl: null,
    createdAt: ADDED,
    updatedAt: ADDED,
    ...given,
  };
}

/** What an API newer than the web app could answer: a type nobody here has heard of. */
const NEWER = {
  kind: 'podcast',
  feed: 'https://learn.example.org/feed',
} as unknown as Course['content'];

const NAMED: Course[] = [
  course({
    id: COURSES.link,
    title: 'Handling price objections',
    description: 'What to say when a customer pushes back on price.',
    content: link('price-objections'),
  }),
  course({
    id: COURSES.draft,
    title: 'Renewal call practice',
    published: false,
    content: video('renewal-call', 754),
  }),
  course({
    id: COURSES.noLength,
    title: 'Product tour',
    published: false,
    content: video('product-tour', null),
  }),
  course({ id: COURSES.empty, title: 'Old induction', published: false, content: null }),
  course({ id: COURSES.crowded, title: 'Data privacy', content: link('data-privacy') }),
  course({ id: COURSES.longTitle, title: LONG_TITLE }),
  course({ ...PICTURED, content: video('closing-a-sale', 1800), thumbnailUrl: OWN_PICTURE }),
  course({
    id: COURSES.uploaded,
    title: 'Warehouse safety',
    content: {
      kind: 'video',
      url: null,
      file: {
        videoId: '66666666-6666-4666-8666-666666666601',
        fileName: 'warehouse-safety.mp4',
        byteSize: 48_000_000,
        contentType: 'video/mp4',
        durationSeconds: 540,
        uploadedAt: ADDED,
      },
      durationSeconds: 540,
      completionPercent: 90,
    },
  }),
  // The admin screens show a coach but cannot make or change one.
  course({
    id: COURSES.coach,
    title: 'Giving feedback with a coach',
    description: 'Practise a difficult conversation with a coach.',
    content: { kind: 'coach', url: 'https://coach.example.org/', targetId: 'giving-feedback' },
  }),
  course({ id: COURSES.packaged, title: 'Working at height', content: { kind: 'scorm' } }),
  course({ id: COURSES.other, title: 'Workplace podcasts', content: NEWER }),
  course({
    id: COURSES.roleplay,
    title: 'A hard renewal call',
    content: { kind: 'roleplay', url: 'https://roleplay.example.org/', targetId: 'renewal' },
  }),
  course({
    id: COURSES.planner,
    title: 'Planning the week with a coach',
    content: { kind: 'coach', url: 'https://coach.example.org/', targetId: 'planning' },
  }),
  // What these two are made of is in modules-data.ts.
  course({ id: COURSES.divided, title: 'Joining the team', published: false, content: null }),
  course({ id: COURSES.manyModules, title: 'Everything about the product', content: null }),
];

const TOPICS = ['Discovery calls', 'Giving feedback', 'Fire safety', 'Expense rules', 'First week'];
const OTHERS = 30;
const generated = (index: number): Course =>
  course({
    id: `33333333-3333-4333-8333-${String(index).padStart(12, '0')}`,
    title: `${TOPICS[index % TOPICS.length] ?? 'Course'}, part ${Math.floor(index / TOPICS.length) + 1}`,
    published: index % THIRD !== 0,
    content: index % 2 === 0 ? video(`part-${index}`, 300) : link(`part-${index}`),
  });

export const seedCourses = (): Course[] =>
  structuredClone([
    ...NAMED,
    ...Array.from({ length: OTHERS }, (_unused, index) => generated(index)),
  ]);

/** How many are enrolled in some of the generated courses, and how many of them completed it. */
export const SMALL_CLASSES: Readonly<Record<string, readonly [number, number]>> = {
  'Discovery calls, part 2': [25, 21],
  'Discovery calls, part 3': [40, 31],
  'Discovery calls, part 5': [32, 21],
  'Discovery calls, part 6': [18, 7],
  'Expense rules, part 2': [60, 60],
};

const FILED: readonly (readonly [RegExp, string])[] = [
  [/^Discovery|^Handling|^Renewal|^Closing/, 'Sales'],
  [/feedback/, 'Leadership'],
  [/^Data|^Fire/, 'Safety and compliance'],
  [/^First week|^Product/, 'New starters'],
];

/** Files the courses under categories; those left over keep none. */
export function fileCourses(courses: Course[]): void {
  for (const each of courses) {
    each.category = FILED.find(([titles]) => titles.test(each.title))?.[1] ?? null;
  }
}

/** An enrolment as the progress report tells it, with the course it is in. */
export type Enrolled = LearnerProgress & { courseId: string };

export type Named = Pick<Person, 'id' | 'displayName' | 'email'>;

/** The reports give an email only for someone without a name. */
export const emailToShow = ({ displayName, email }: Named): string | null =>
  displayName === null ? email : null;

/** Someone just enrolled: no attempt yet. */
export const enrolled = (courseId: string, person: Named, enrolmentId: string): Enrolled => ({
  courseId,
  enrolmentId,
  userId: person.id,
  displayName: person.displayName,
  email: emailToShow(person),
  enrolledAt: ADDED,
  removedAt: null,
  completedAt: null,
  attempt: null,
  scores: [],
});

const attemptOf = (row: Enrolled, progress: number, seconds: number): Enrolled['attempt'] => ({
  attemptId: row.enrolmentId.replace(/^\w{8}/, '55555555'),
  progress,
  timeSpentSeconds: seconds,
  startedAt: ADDED,
  lastActivityAt: ACTIVE,
  completedAt: progress === 1 ? ACTIVE : null,
});

// The API sees into a video, so it tells a share and a time. Of a link it knows only that it was
// opened, then that it was completed.
export const notOpened = (row: Enrolled): Enrolled => row;
export const opened = (row: Enrolled): Enrolled => ({ ...row, attempt: attemptOf(row, 0, 0) });
export const confirmed = (row: Enrolled): Enrolled => ({
  ...row,
  completedAt: ACTIVE,
  attempt: attemptOf(row, 1, 0),
});
/** Completed before attempts were recorded. */
export const completedEarlier = (row: Enrolled): Enrolled => ({ ...row, completedAt: ACTIVE });
export const watched = (row: Enrolled, progress: number): Enrolled => ({
  ...row,
  attempt: attemptOf(row, progress, WATCHED_SECONDS),
});
