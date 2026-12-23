import { describe, expect, it } from 'vitest';
import { AttemptParams, LearnerCompletion, ProgressReportBody } from '../attempt.js';
import {
  CourseListQuery,
  CourseParams,
  CreateCourseBody,
  MAX_DESCRIPTION_LENGTH,
  MAX_SEARCH_LENGTH,
  MAX_TITLE_LENGTH,
  UpdateCourseBody,
} from '../course.js';
import { EnrolmentParams } from '../enrolment.js';
import { DEFAULT_PAGE_SIZE, MAX_CURSOR_LENGTH, MAX_PAGE_SIZE, PageQuery } from '../paging.js';

const content = { kind: 'link', url: 'https://example.test/a' };

describe('creating a course', () => {
  it('needs only a title, with the spaces around it removed', () => {
    expect(CreateCourseBody.parse({ title: '  Safety  ' })).toEqual({ title: 'Safety' });
  });

  it.each([
    ['no title', {}],
    ['a title of spaces', { title: '   ' }],
    ['a title over the limit', { title: 'a'.repeat(MAX_TITLE_LENGTH + 1) }],
    [
      'a description over the limit',
      { title: 'T', description: 'a'.repeat(MAX_DESCRIPTION_LENGTH + 1) },
    ],
    ['a title with a NUL in it', { title: 'T\u0000' }],
    ['a title with a line break in it', { title: 'T\nU' }],
    ['a description with a NUL in it', { title: 'T', description: 'a\u0000' }],
    ['a published flag', { title: 'T', published: true }],
    ['an organisation', { title: 'T', organisationId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01' }],
    ['content that is not valid', { title: 'T', content: { kind: 'link', url: 'javascript:1' } }],
  ])('refuses %s', (_, body) => {
    expect(CreateCourseBody.safeParse(body).success).toBe(false);
  });
});

describe('a description', () => {
  it('may have line breaks', () => {
    const body = { title: 'T', description: 'one\ntwo' };
    expect(CreateCourseBody.parse(body)).toEqual(body);
  });
});

describe('changing a course', () => {
  it.each([{ title: 'New' }, { description: null }, { content }])('accepts %j alone', (body) => {
    expect(UpdateCourseBody.safeParse(body).success).toBe(true);
  });

  it.each([
    ['nothing', {}],
    ['a published flag', { published: true }],
    ['content set to nothing', { content: null }],
  ])('refuses %s', (_, body) => {
    expect(UpdateCourseBody.safeParse(body).success).toBe(false);
  });
});

describe('a page of a list', () => {
  it('is 25 long unless asked otherwise', () => {
    expect(PageQuery.parse({})).toEqual({ limit: DEFAULT_PAGE_SIZE });
  });

  it('reads the size from the address', () => {
    expect(PageQuery.parse({ limit: '7' }).limit).toBe(7);
  });

  it.each([
    ['a size of 0', { limit: '0' }],
    ['a size over the most allowed', { limit: String(MAX_PAGE_SIZE + 1) }],
    ['a size with a fraction', { limit: '2.5' }],
    ['a size that is not a number', { limit: 'many' }],
    ['a size given twice', { limit: ['1', '2'] }],
    ['an empty cursor', { cursor: '' }],
    ['a cursor over the limit', { cursor: 'a'.repeat(MAX_CURSOR_LENGTH + 1) }],
    ['a cursor given twice', { cursor: ['a', 'b'] }],
  ])('refuses %s', (_, query) => {
    expect(PageQuery.safeParse(query).success).toBe(false);
  });
});

describe('the course list filters', () => {
  it.each([
    ['true', true],
    ['false', false],
  ])('read published=%s as %s', (given, expected) => {
    expect(CourseListQuery.parse({ published: given }).published).toBe(expected);
  });

  it.each([
    ['published that is neither true nor false', { published: 'yes' }],
    ['a kind outside the list', { kind: 'game' }],
    ['a search over the limit', { search: 'a'.repeat(MAX_SEARCH_LENGTH + 1) }],
    ['a search of spaces', { search: '  ' }],
    ['a search with a NUL in it', { search: 'a\u0000' }],
  ])('refuse %s', (_, query) => {
    expect(CourseListQuery.safeParse(query).success).toBe(false);
  });
});

describe('an id in a path', () => {
  // Postgres holds ids that are not a numbered uuid version, and they must stay reachable.
  const plain = '00000000-0000-0000-0000-000000000001';

  it('is any id Postgres can hold', () => {
    expect(CourseParams.parse({ courseId: plain })).toEqual({ courseId: plain });
    expect(AttemptParams.parse({ attemptId: plain })).toEqual({ attemptId: plain });
    expect(EnrolmentParams.parse({ courseId: plain, userId: plain })).toEqual({
      courseId: plain,
      userId: plain,
    });
  });

  it.each(['not-an-id', '', '00000000-0000-0000-0000-00000000000', "1' or '1'='1"])(
    'refuses %j',
    (id) => {
      expect(CourseParams.safeParse({ courseId: id }).success).toBe(false);
      expect(AttemptParams.safeParse({ attemptId: id }).success).toBe(false);
      expect(EnrolmentParams.safeParse({ courseId: id, userId: id }).success).toBe(false);
    },
  );
});

describe('a progress report', () => {
  const launchId = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a99';

  it.each([
    ['a negative position', { positionSeconds: -1, watchedSeconds: 1 }],
    ['negative play time', { positionSeconds: 1, watchedSeconds: -1 }],
    ['play time over a day', { positionSeconds: 1, watchedSeconds: 86_401 }],
    ['play time that is not a number', { positionSeconds: 1, watchedSeconds: '10' }],
    ['play time that is not finite', { positionSeconds: 1, watchedSeconds: Infinity }],
    ['no play time', { positionSeconds: 1 }],
    ['a length for the video', { positionSeconds: 1, watchedSeconds: 1, durationSeconds: 1 }],
    ['a progress share', { positionSeconds: 1, watchedSeconds: 1, progress: 1 }],
    ['no launch id', { launchId: undefined, positionSeconds: 1, watchedSeconds: 1 }],
    ['a launch id that is not one', { launchId: 'x', positionSeconds: 1, watchedSeconds: 1 }],
  ])('refuses %s', (_, body) => {
    expect(ProgressReportBody.safeParse({ launchId, ...body }).success).toBe(false);
  });

  it('accepts fractions of a second', () => {
    const body = { launchId, positionSeconds: 12.5, watchedSeconds: 30.25 };
    expect(ProgressReportBody.parse(body)).toEqual(body);
  });
});

describe('how a course is completed, as a learner is told', () => {
  it.each([{ rule: 'on_open' }, { rule: 'on_confirm' }, { rule: 'watched_share', percent: 90 }])(
    'accepts %j',
    (completion) => {
      expect(LearnerCompletion.parse(completion)).toEqual(completion);
    },
  );

  it.each([
    { rule: 'watched_share' },
    { rule: 'watched_share', percent: 0 },
    { rule: 'watched_share', percent: 101 },
    { rule: 'on_finish' },
  ])('refuses %j', (completion) => {
    expect(LearnerCompletion.safeParse(completion).success).toBe(false);
  });
});
