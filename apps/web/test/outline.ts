import type { ItemLaunchResponse } from '@open-lms/contracts';
import type { MyItem, MyOutline } from '../app/_api/my-outline';
import { attemptProgress, COURSE_ID, launchAnswer } from './learning';

const id = (last: number): string => `4d5e6f7a-0000-4000-8000-${String(last).padStart(12, '0')}`;

export const ITEMS = { welcome: id(1), objections: id(2), pricing: id(3), game: id(4) } as const;
const DONE = '2026-12-05T10:00:00.000Z';

const link = (itemId: string, title: string, over: Partial<MyItem> = {}): MyItem =>
  ({
    id: itemId,
    title,
    description: null,
    kind: 'link',
    durationSeconds: null,
    linkHost: 'intranet.example.org',
    completion: { rule: 'on_confirm' },
    state: 'not_started',
    attempt: null,
    ...over,
  }) as MyItem;

export const done = (item: MyItem): MyItem => ({
  ...item,
  state: 'completed',
  attempt: attemptProgress({ progress: 1, completedAt: DONE }),
});

/** Two modules and four items: the first is done, the second is a video, the last a package. */
export function outline(over: Partial<MyOutline> = {}): MyOutline {
  const video = {
    kind: 'video',
    durationSeconds: 720,
    linkHost: null,
    completion: { rule: 'watched_share', percent: 90 },
  } as const;
  const game = { kind: 'scorm', linkHost: null, completion: { rule: 'content_reports' } } as const;
  const basics = [
    done(link(ITEMS.welcome, 'Welcome')),
    link(ITEMS.objections, 'Price objections', video),
  ];
  const practice = [
    link(ITEMS.pricing, 'Our pricing page'),
    link(ITEMS.game, 'Pricing game', game),
  ];
  return {
    courseId: COURSE_ID,
    title: 'Sales onboarding',
    state: 'in_progress',
    completedAt: null,
    available: true,
    itemCounts: { total: 4, completed: 1 },
    attempt: attemptProgress({ progress: 0.25 }),
    modules: [
      { id: id(11), title: 'The basics', items: basics },
      { id: id(12), title: 'Practice', items: practice },
    ],
    ...over,
  };
}

/** The same course with some of its items changed, or left out where `change` answers null. */
export function changed(source: MyOutline, change: (item: MyItem) => MyItem | null): MyOutline {
  const modules = source.modules.map((module) => ({
    ...module,
    items: module.items.flatMap((item) => change(item) ?? []),
  }));
  return { ...source, modules };
}

export const only = (itemId: string, source = outline()): MyOutline =>
  changed(source, (item) => (item.id === itemId ? item : null));

export const itemAnswer = (over: Partial<ItemLaunchResponse> = {}): ItemLaunchResponse => ({
  ...launchAnswer({ course: { id: COURSE_ID, title: 'Sales onboarding' } }),
  item: { id: ITEMS.objections, title: 'Price objections' },
  ...over,
});
