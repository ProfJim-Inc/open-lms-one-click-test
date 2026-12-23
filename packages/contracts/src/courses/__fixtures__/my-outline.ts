import { type ItemLaunchResponse, type MyOutline } from '../my-outline.js';
import {
  BASICS,
  COURSE,
  id,
  OBJECTIONS,
  PRACTICE,
  PRICING,
  TITLES,
  VIDEO_URL,
  WELCOME,
} from './modules.js';

const COURSE_TITLE = 'Sales onboarding';
const AT = '2026-12-23T09:00:00.000Z';
const LATER = '2026-12-23T09:20:00.000Z';

const progress = (attemptId: string, share: number, completedAt: string | null) => ({
  attemptId,
  progress: share,
  timeSpentSeconds: 120,
  startedAt: AT,
  lastActivityAt: LATER,
  completedAt,
});

export const OUTLINE: MyOutline = {
  courseId: COURSE,
  title: COURSE_TITLE,
  state: 'in_progress',
  completedAt: null,
  available: true,
  itemCounts: { total: 3, completed: 1 },
  attempt: progress(id(500), 0.5, null),
  modules: [
    {
      id: BASICS,
      title: TITLES.basics,
      items: [
        {
          id: WELCOME,
          title: TITLES.welcome,
          description: TITLES.about,
          kind: 'link',
          durationSeconds: null,
          linkHost: 'example.test',
          completion: { rule: 'on_confirm' },
          state: 'completed',
          attempt: progress(id(501), 1, LATER),
        },
        {
          id: OBJECTIONS,
          title: TITLES.objections,
          description: null,
          kind: 'video',
          durationSeconds: 240,
          linkHost: null,
          completion: { rule: 'watched_share', percent: 90 },
          state: 'in_progress',
          attempt: progress(id(502), 0.5, null),
        },
      ],
    },
    {
      id: PRACTICE,
      title: TITLES.practice,
      items: [
        {
          id: PRICING,
          title: TITLES.pricing,
          description: null,
          kind: 'scorm',
          durationSeconds: null,
          linkHost: null,
          completion: { rule: 'content_reports' },
          state: 'not_started',
          attempt: null,
        },
      ],
    },
  ],
};

export const LAUNCHED: ItemLaunchResponse = {
  attempt: progress(id(502), 0.5, null),
  course: { id: COURSE, title: COURSE_TITLE },
  item: { id: OBJECTIONS, title: TITLES.objections },
  content: {
    kind: 'video',
    url: VIDEO_URL,
    file: null,
    durationSeconds: 240,
    completionPercent: 90,
  },
  resumePositionSeconds: 118,
  reportEverySeconds: 30,
  launchId: id(600),
  playback: null,
  scorm: null,
  cmi5: null,
};
