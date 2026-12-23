import { describe, expect, it } from 'vitest';
import {
  attemptProgress,
  COURSE_ID,
  launchedCourse,
  legacyCourse,
  myCourse,
  newerCourse,
} from '../../../../test/learning';
import { durationText, percentOf, toCourseRow } from '../course-row';

const DONE = '2026-12-05T10:00:00.000Z';
const video = (durationSeconds: number | null) =>
  myCourse({ course: { ...myCourse().course, durationSeconds } });

describe('how long a course is', () => {
  it.each<[number | null, string | null]>([
    [null, null],
    [0, null],
    [1, '1 s'],
    [20, '20 s'],
    [59, '59 s'],
    [60, '1 min'],
    [90, '2 min'],
    [720, '12 min'],
    [749, '12 min'],
    [750, '13 min'],
    [3600, '1 h'],
    [5400, '1 h 30 min'],
    [86_400, '24 h'],
  ])('%s seconds reads %s', (seconds, text) => {
    expect(durationText(seconds)).toBe(text);
  });
});

describe('how far a course is, as a whole percent', () => {
  it.each<[number, number]>([
    [0, 0],
    [0.004, 0],
    [0.4, 40],
    [0.999, 99],
    [1, 100],
    [1.2, 100],
    [-1, 0],
  ])('%s of the way reads %i', (progress, percent) => {
    expect(percentOf(progress)).toBe(percent);
  });
});

describe('a row of My courses', () => {
  it('says how many items a course made of modules has', () => {
    const course = { ...myCourse().course, kind: null, durationSeconds: null, completion: null };
    const kind = (total: number) =>
      toCourseRow(myCourse({ course, itemCounts: { total, completed: 0 } })).kind;
    expect([kind(6), kind(1)]).toEqual(['6 items', '1 item']);
  });

  it('names the course and links to its page', () => {
    const row = toCourseRow(myCourse());
    expect(row).toMatchObject({ title: 'Fire safety at work', href: `/courses/${COURSE_ID}` });
  });

  it('is keyed by the enrolment', () => {
    expect(toCourseRow(myCourse()).key).toBe(myCourse().enrolmentId);
  });

  it('says a video is a video, with its length', () => {
    expect(toCourseRow(myCourse())).toMatchObject({ kind: 'Video', duration: '12 min' });
  });

  it('says a link course is a web page, with no length when none was typed', () => {
    const link = myCourse({
      course: { ...myCourse().course, kind: 'link', durationSeconds: null },
    });
    expect(toCourseRow(link)).toMatchObject({ kind: 'Web page', duration: null });
  });

  it.each([
    ['coach', 'Coach'],
    ['roleplay', 'Roleplay'],
    ['lti', 'Outside tool'],
  ] as const)('labels a %s course "%s"', (kind, label) => {
    expect(toCourseRow(launchedCourse(kind)).kind).toBe(label);
  });

  it('calls a course of a type it does not know a course, and links to it', () => {
    expect(toCourseRow(newerCourse())).toMatchObject({
      title: 'Workplace podcasts',
      kind: 'Course',
      href: `/courses/${COURSE_ID}`,
    });
  });

  it('is not started with no attempt', () => {
    expect(toCourseRow(myCourse())).toMatchObject({ state: 'not_started', percent: null });
  });

  it('is in progress with how far the server says', () => {
    const attempt = attemptProgress({ progress: 0.4 });
    const row = toCourseRow(myCourse({ state: 'in_progress', attempt }));
    expect(row).toMatchObject({ state: 'in_progress', percent: 40, completedAt: null });
  });

  it('takes the state from the server, even at full progress it has not completed', () => {
    const attempt = attemptProgress({ progress: 1 });
    const row = toCourseRow(myCourse({ state: 'in_progress', attempt }));
    expect(row).toMatchObject({ state: 'in_progress', percent: 100 });
  });

  it('is completed with when, from the enrolment', () => {
    const row = toCourseRow(
      myCourse({ state: 'completed', completedAt: DONE, attempt: attemptProgress() }),
    );
    expect(row).toMatchObject({ state: 'completed', completedAt: DONE, percent: null });
  });

  it('falls back to when the attempt was completed', () => {
    const attempt = attemptProgress({ completedAt: DONE });
    const row = toCourseRow(myCourse({ state: 'completed', attempt }));
    expect(row).toMatchObject({ state: 'completed', completedAt: DONE });
  });

  it('is listed but cannot be opened once the course is taken offline', () => {
    const row = toCourseRow(myCourse({ state: 'completed', available: false, completedAt: DONE }));
    expect(row).toMatchObject({ href: null, state: 'completed' });
  });

  it('has no kind for a course completed before it had content, and cannot be opened', () => {
    expect(toCourseRow(legacyCourse())).toMatchObject({
      kind: null,
      href: null,
      state: 'completed',
      completedAt: '2025-03-14T09:00:00.000Z',
    });
  });

  it('never works the state out for itself', () => {
    const attempt = attemptProgress({ progress: 1, completedAt: DONE });
    expect(toCourseRow(myCourse({ state: 'not_started', attempt })).state).toBe('not_started');
  });

  it('keeps a video with no typed length', () => {
    expect(toCourseRow(video(null)).duration).toBeNull();
  });
});
