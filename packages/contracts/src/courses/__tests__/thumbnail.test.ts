import { describe, expect, it } from 'vitest';
import { MAX_URL_LENGTH } from '../content.js';
import { Course, CreateCourseBody, UpdateCourseBody } from '../course.js';

const PICTURE = 'https://images.example.test/safety.webp';

const REFUSED: [string, unknown][] = [
  ['a script address', 'javascript:alert(1)'],
  ['inline data', 'data:image/png;base64,AAAA'],
  ['an address with a name and password', 'https://a:b@images.example.test/a.png'],
  ['an address with no site', '/pictures/a.png'],
  ['an address over the limit', `https://images.example.test/${'a'.repeat(MAX_URL_LENGTH)}`],
  ['an empty address', ''],
  ['a number', 7],
];

const course = {
  id: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01',
  title: 'Safety',
  description: null,
  category: null,
  published: false,
  content: null,
  createdAt: '2026-11-02T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

describe('the thumbnail of a new course', () => {
  it('is an http or https address, kept as the URL parser writes it', () => {
    const body = CreateCourseBody.parse({
      title: 'T',
      thumbnailUrl: 'HTTPS://Images.Example.test',
    });
    expect(body.thumbnailUrl).toBe('https://images.example.test/');
  });

  it('may be said to be missing', () => {
    expect(CreateCourseBody.parse({ title: 'T', thumbnailUrl: null }).thumbnailUrl).toBeNull();
  });

  it('is left out of the body when it is not sent', () => {
    expect(CreateCourseBody.parse({ title: 'T' })).toEqual({ title: 'T' });
  });

  it.each(REFUSED)('refuses %s', (_, thumbnailUrl) => {
    expect(CreateCourseBody.safeParse({ title: 'T', thumbnailUrl }).success).toBe(false);
  });
});

describe('changing the thumbnail of a course', () => {
  it('is a change on its own', () => {
    expect(UpdateCourseBody.parse({ thumbnailUrl: PICTURE })).toEqual({ thumbnailUrl: PICTURE });
  });

  it('takes the picture away when set to nothing', () => {
    expect(UpdateCourseBody.parse({ thumbnailUrl: null })).toEqual({ thumbnailUrl: null });
  });

  it.each(REFUSED)('refuses %s', (_, thumbnailUrl) => {
    expect(UpdateCourseBody.safeParse({ thumbnailUrl }).success).toBe(false);
  });
});

describe('a course as the API answers it', () => {
  it.each([PICTURE, null])('says its thumbnail: %j', (thumbnailUrl) => {
    expect(Course.parse({ ...course, thumbnailUrl }).thumbnailUrl).toBe(thumbnailUrl);
  });

  it('is not a course when it does not say whether it has one', () => {
    expect(Course.safeParse(course).success).toBe(false);
  });
});
