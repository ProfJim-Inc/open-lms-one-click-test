// Courses made of modules. Each item is kept as an enrolment of its own inside the course's, so
// everything the mock does for a course (launch, reports, packages) works for an item too.
import { randomUUID } from 'node:crypto';
import type { CourseContent } from '@open-lms/contracts';
import type { MockAttempt, MockCourse, MockEnrolment } from './courses.ts';
import { MOCK_API_PORT } from './personas.ts';

const MOCK = `http://localhost:${MOCK_API_PORT}`;
const JOINED = '2026-12-14T09:00:00.000Z';
const FINISHED = '2026-12-08T09:00:00.000Z';

const course = (last: string): string => `5e5e5e5e-0000-4000-8000-${last.padStart(12, '0')}`;
const id = (kind: 'a' | 'b', number: number, place: number): string =>
  `6f6f6f6${kind}-0000-4000-8${String(number).padStart(3, '0')}-${String(place).padStart(12, '0')}`;

export const MODULE_COURSES = {
  onboarding: course('1'),
  /** Made with modules, but of a single item. */
  single: course('2'),
  /** As many items as a course can hold, with the longest names. */
  biggest: course('3'),
  /** Completed before its last item was put in. */
  grown: course('4'),
  /** On a learning path, before the course of a single item. */
  onSite: course('5'),
} as const;

const NUMBER = { onboarding: 1, single: 2, biggest: 3, grown: 4, onSite: 5 } as const;
/** The id of an item by its place in the course, counted from 1 over all modules. */
export const itemId = (key: keyof typeof NUMBER, place: number): string =>
  id('b', NUMBER[key], place);

const page = (slug: string, rule: 'on_open' | 'on_confirm' = 'on_confirm'): CourseContent => ({
  kind: 'link',
  url: `${MOCK}/__pages/${slug}`,
  completionRule: rule,
});
const clip = (seconds: number, completionPercent: number): CourseContent => ({
  kind: 'video',
  url: `${MOCK}/__media/clip.wav?seconds=${seconds}`,
  file: null,
  durationSeconds: seconds,
  completionPercent,
});

interface Item {
  title: string;
  content: CourseContent;
  description?: string;
  done?: boolean;
}

const attempt = (completedAt: string): MockAttempt => ({
  attemptId: randomUUID(),
  progress: 1,
  timeSpentSeconds: 0,
  startedAt: completedAt,
  lastActivityAt: completedAt,
  completedAt,
  positionSeconds: 0,
  claimedSeconds: null,
  launchId: null,
  videoId: null,
});

const enrolled = (held: MockCourse, completedAt: string | null): MockEnrolment => ({
  enrolmentId: randomUUID(),
  enrolledAt: JOINED,
  completedAt,
  removed: false,
  course: held,
  attempt: null,
});

function made(
  key: keyof typeof NUMBER,
  about: { title: string; description?: string; completedAt?: string },
  modules: readonly { title: string; items: readonly Item[] }[],
): MockEnrolment {
  const { title, description = null, completedAt = null } = about;
  const base = { published: true, content: null };
  let place = 0;
  return {
    ...enrolled({ ...base, id: MODULE_COURSES[key], title, description }, completedAt),
    modules: modules.map((module, index) => ({
      id: id('a', NUMBER[key], index + 1),
      title: module.title,
      items: module.items.map((item) => {
        place += 1;
        const { done, description: text = null, ...rest } = item;
        const held = { ...base, ...rest, id: itemId(key, place), description: text };
        const when = done ? FINISHED : null;
        return { ...enrolled(held, when), attempt: when === null ? null : attempt(when) };
      }),
    })),
  };
}

const onboarding = (): MockEnrolment =>
  made(
    'onboarding',
    {
      title: 'Sales onboarding',
      description: 'Handle price push-back and close renewals with confidence.',
    },
    [
      {
        title: 'The basics',
        items: [
          { title: 'Welcome', content: page('welcome'), done: true },
          // Short, and done at half: a test can watch it complete while it is still playing.
          {
            title: 'Why price objections happen',
            description: 'What a customer means by "too expensive".',
            content: clip(8, 50),
          },
          { title: 'Our pricing page', content: page('pricing', 'on_open') },
        ],
      },
      {
        title: 'Practice',
        items: [
          { title: 'Pricing game', content: { kind: 'scorm' } },
          { title: 'Renewal call', content: { kind: 'cmi5' } },
        ],
      },
      { title: 'Before you go', items: [{ title: 'Sales handbook', content: page('handbook') }] },
    ],
  );

const LONG_WORD = 'Donaudampfschifffahrtsgesellschaft'.repeat(2);
const LONG_NAME = 'What to say when a customer compares our price with three others at once, part';
const MODULES = 10;
const PER_MODULE = 20;

const biggest = (): MockEnrolment =>
  made(
    'biggest',
    { title: `Everything about ${LONG_WORD}`, description: 'Every lesson we have, in one place.' },
    Array.from({ length: MODULES }, (_module, module) => ({
      title: `${module % 2 === 0 ? LONG_WORD : LONG_NAME} ${module + 1}`,
      items: Array.from({ length: PER_MODULE }, (_item, item) => ({
        title: `${item % PER_MODULE === 1 ? LONG_WORD : LONG_NAME} ${item + 1}`,
        content: page(`lesson-${module}-${item}`),
        done: module < 2,
      })),
    })),
  );

const single = (): MockEnrolment =>
  made('single', { title: 'Your first day', description: 'Where to go and who to ask.' }, [
    { title: 'Start here', items: [{ title: 'The first day page', content: page('first-day') }] },
  ]);

const grown = (): MockEnrolment =>
  made('grown', { title: 'Data privacy basics', completedAt: FINISHED }, [
    {
      title: 'What to know',
      items: [
        { title: 'What counts as personal data', content: page('personal-data'), done: true },
        { title: 'Sharing safely', content: page('sharing'), done: true },
        { title: 'New rules for photos', content: page('photos') },
      ],
    },
  ]);

const onSite = (): MockEnrolment =>
  made('onSite', { title: 'Safe on site' }, [
    { title: 'Before you start', items: [{ title: 'Gear', content: page('gear', 'on_open') }] },
    { title: 'On the day', items: [{ title: 'Signals', content: page('signals', 'on_open') }] },
  ]);

export const pathModuleCourses = (): MockEnrolment[] => [single(), onSite()];

export const moduleCourses = (): MockEnrolment[] => [onboarding(), single(), biggest(), grown()];
