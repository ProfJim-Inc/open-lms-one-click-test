import type { Enrolment, LearnerProgress, ScormPackage } from '@open-lms/contracts';
import type { Course } from '../app/_api/course-shape';

export const COURSE_ID = '22222222-2222-4222-8222-222222222201';
export const LEARNER_ID = '11111111-1111-4111-8111-111111111106';

const CREATED = '2026-11-02T10:00:00.000Z';

/** A published link course, changed by what a test passes. */
export function aCourse(changes: Partial<Course> = {}): Course {
  return {
    id: COURSE_ID,
    title: 'Handling price objections',
    description: 'What to say when a customer pushes back on price.',
    category: null,
    published: true,
    content: { kind: 'link', url: 'https://learn.example.org/price', completionRule: 'on_confirm' },
    thumbnailUrl: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...changes,
  };
}

export const aVideo = (changes: Partial<Course> = {}): Course =>
  aCourse({
    title: 'Renewal call practice',
    content: {
      kind: 'video',
      url: 'https://media.example.org/renewal.mp4',
      file: null,
      durationSeconds: 754,
      completionPercent: 90,
    },
    ...changes,
  });

/** A coach or a roleplay: it runs on its own server, which sends back the result. */
const launched = (kind: 'coach' | 'roleplay', title: string, changes: Partial<Course>): Course =>
  aCourse({
    title,
    content: { kind, url: 'https://coach.example.org/', targetId: 'giving-feedback' },
    ...changes,
  });

export const aCoach = (changes: Partial<Course> = {}): Course =>
  launched('coach', 'Giving feedback', changes);

export const aRoleplay = (changes: Partial<Course> = {}): Course =>
  launched('roleplay', 'A hard renewal call', changes);

export const aToolCourse = (changes: Partial<Course> = {}): Course =>
  aCourse({
    title: 'Practice call',
    content: {
      kind: 'lti',
      toolId: '44444444-4444-4444-8444-444444444401',
      url: 'https://tool.example.org/launch',
    },
    ...changes,
  });

/** The same video, uploaded as a file instead of given by its address. */
export const anUploadedVideo = (): Course =>
  aVideo({
    content: {
      kind: 'video',
      url: null,
      file: {
        videoId: '55555555-5555-4555-8555-555555555501',
        fileName: 'renewal-call.mp4',
        byteSize: 48_000_000,
        contentType: 'video/mp4',
        durationSeconds: 754,
        uploadedAt: CREATED,
      },
      durationSeconds: 754,
      completionPercent: 90,
    },
  });

export function anEnrolment(changes: Partial<Enrolment> = {}): Enrolment {
  return {
    id: '33333333-3333-4333-8333-333333333301',
    courseId: COURSE_ID,
    userId: LEARNER_ID,
    enrolledAt: CREATED,
    completedAt: null,
    removedAt: null,
    byHand: true,
    ...changes,
  };
}

/** A learner who has started: a third of the way, ten minutes in. */
export function aLearner(changes: Partial<LearnerProgress> = {}): LearnerProgress {
  return {
    enrolmentId: '33333333-3333-4333-8333-333333333301',
    userId: LEARNER_ID,
    displayName: 'Grace Mbeki',
    email: null,
    enrolledAt: CREATED,
    removedAt: null,
    completedAt: null,
    attempt: {
      attemptId: '44444444-4444-4444-8444-444444444401',
      progress: 0.34,
      timeSpentSeconds: 600,
      startedAt: '2026-11-03T08:00:00.000Z',
      lastActivityAt: '2026-11-03T08:10:00.000Z',
      completedAt: null,
    },
    scores: [],
    ...changes,
  };
}

/** A course that opens an uploaded package. The API tells no more of it than its type. */
export const aPackageCourse = (
  kind: 'scorm' | 'cmi5' = 'scorm',
  changes: Partial<Course> = {},
): Course => aCourse({ title: 'Data safety', content: { kind }, ...changes });

/** A course of a type this build has never heard of. */
export const anOtherCourse = (changes: Partial<Course> = {}): Course =>
  aCourse({ title: 'Role play', content: { kind: 'other' }, ...changes });

/** What the API answers when a SCORM package was added. */
export function anAddedPackage(changes: Partial<ScormPackage> = {}): ScormPackage {
  return {
    id: '77777777-7777-4777-8777-777777777701',
    courseId: COURSE_ID,
    version: 1,
    scormVersion: '2004',
    title: 'Data safety basics',
    fileCount: 12,
    totalBytes: 3_145_728,
    warnings: [],
    createdAt: CREATED,
    ...changes,
  };
}
