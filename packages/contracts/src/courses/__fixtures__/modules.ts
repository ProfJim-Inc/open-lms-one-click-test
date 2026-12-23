import {
  type CourseModules,
  type SaveModulesBody,
  type UploadedCmi5Item,
  type UploadedScormItem,
} from '../modules.js';

export const id = (last: number): string =>
  `00000000-0000-4000-8000-${String(last).padStart(12, '0')}`;

export const COURSE = id(100);
export const BASICS = id(201);
export const PRACTICE = id(202);
export const WELCOME = id(301);
export const OBJECTIONS = id(302);
export const PRICING = id(303);

export const VIDEO_URL = 'https://example.test/objections.mp4';
export const TITLES = {
  basics: 'The basics',
  practice: 'Practice',
  welcome: 'Welcome',
  about: 'What this course covers',
  objections: 'Why price objections happen',
  pricing: 'Pricing game',
} as const;

const link = (url: string) => ({ kind: 'link', url, completionRule: 'on_confirm' }) as const;

export const MODULES: CourseModules = {
  courseId: COURSE,
  revision: 4,
  canChange: true,
  modules: [
    {
      id: BASICS,
      title: TITLES.basics,
      items: [
        {
          id: WELCOME,
          title: TITLES.welcome,
          description: TITLES.about,
          content: link('https://example.test/welcome'),
          started: true,
        },
        {
          id: OBJECTIONS,
          title: TITLES.objections,
          description: null,
          content: {
            kind: 'video',
            url: VIDEO_URL,
            file: null,
            durationSeconds: 240,
            completionPercent: 90,
          },
          started: true,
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
          content: { kind: 'scorm' },
          started: false,
        },
      ],
    },
  ],
};

/** A course that was never divided: its module and its item have the course's id. */
export const UNDIVIDED: CourseModules = {
  courseId: COURSE,
  revision: 0,
  canChange: true,
  modules: [
    {
      id: COURSE,
      title: null,
      items: [
        {
          id: COURSE,
          title: 'Fire safety basics',
          description: null,
          content: link('https://example.test/fire'),
          started: false,
        },
      ],
    },
  ],
};

/** Renames the first module, keeps its items, adds one, and puts the package first. */
export const SAVE: SaveModulesBody = {
  revision: 4,
  modules: [
    {
      id: PRACTICE,
      title: TITLES.practice,
      items: [{ id: PRICING, title: TITLES.pricing, description: null }],
    },
    {
      id: BASICS,
      title: 'Before you call',
      items: [
        { id: WELCOME, title: TITLES.welcome, description: TITLES.about },
        { id: OBJECTIONS, title: TITLES.objections, description: null },
        {
          title: 'Our price list',
          description: null,
          content: link('https://example.test/prices'),
        },
      ],
    },
  ],
};

const uploaded = {
  id: id(400),
  courseId: COURSE,
  version: 1,
  title: TITLES.pricing,
  fileCount: 34,
  totalBytes: 2_480_000,
  warnings: [],
  createdAt: '2026-12-23T09:00:00.000Z',
};

export const UPLOADED_SCORM: UploadedScormItem = {
  itemId: PRICING,
  package: { ...uploaded, scormVersion: '1.2' },
  course: MODULES,
};

export const UPLOADED_CMI5: UploadedCmi5Item = {
  itemId: PRICING,
  package: uploaded,
  course: MODULES,
};
