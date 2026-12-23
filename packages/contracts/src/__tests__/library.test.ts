import { describe, expect, it } from 'vitest';
import {
  AddLibraryItemBody,
  LibraryItem,
  LibraryListQuery,
  UpdateLibraryItemBody,
} from '../library.js';

const LINK = { kind: 'link', url: 'https://example.test/guide' };
const COACH = { kind: 'coach', url: 'https://coach.example.test', targetId: 'coach-7' };

const adds = (body: object) => AddLibraryItemBody.safeParse({ title: 'Guide', ...body }).success;

describe('adding to the library', () => {
  it('needs a title and content, and fills in the rest', () => {
    expect(AddLibraryItemBody.parse({ title: ' Guide ', content: LINK })).toEqual({
      title: 'Guide',
      description: null,
      content: { ...LINK, completionRule: 'on_confirm' },
      thumbnailUrl: null,
    });
  });

  it.each([
    ['a video', { kind: 'video', url: 'https://example.test/talk.mp4' }],
    ['a coach', COACH],
    ['a roleplay', { ...COACH, kind: 'roleplay' }],
  ])('takes %s', (_, content) => {
    expect(adds({ content })).toBe(true);
  });

  it.each([
    ['no content', undefined],
    ['a package, which belongs to one course', { kind: 'scorm' }],
    ['an outside tool', { kind: 'lti', toolId: '7f0c2b5e-52d5-4f0b-9f43-2f6f0f4b8a11' }],
    ['a text, which nothing plays', { kind: 'text', url: 'https://example.test' }],
    ['a script address', { kind: 'link', url: 'javascript:alert(1)' }],
    ['a coach without its id', { kind: 'coach', url: 'https://coach.example.test' }],
    ['a coach id that changes the path', { ...COACH, targetId: '../admin' }],
    ['a coach address with a question', { ...COACH, url: 'https://coach.example.test/?a=1' }],
    ['a coach address with a fragment', { ...COACH, url: 'https://coach.example.test/#a' }],
    ['a web page with a coach id', { ...LINK, targetId: 'coach-7' }],
  ])('refuses %s', (_, content) => {
    expect(adds({ content })).toBe(false);
  });

  it('refuses a description over the limit of a course item', () => {
    expect(adds({ content: LINK, description: 'a'.repeat(500) })).toBe(true);
    expect(adds({ content: LINK, description: 'a'.repeat(501) })).toBe(false);
  });
});

describe('changing a library item', () => {
  it('leaves out what was not sent', () => {
    expect(UpdateLibraryItemBody.parse({ title: 'New' })).toEqual({ title: 'New' });
  });

  it.each([[{}], [{ title: '' }], [{ archivedAt: null }], [{ content: null }]])(
    'refuses %j',
    (body) => {
      expect(UpdateLibraryItemBody.safeParse(body).success).toBe(false);
    },
  );
});

describe('the library list', () => {
  it('holds what is offered unless the archived ones are asked for', () => {
    expect(LibraryListQuery.parse({})).toEqual({
      limit: 25,
      archived: false,
      forCourse: false,
    });
    expect(LibraryListQuery.parse({ archived: 'true' }).archived).toBe(true);
  });

  it('is filtered by a kind the library can hold', () => {
    expect(LibraryListQuery.safeParse({ kind: 'coach' }).success).toBe(true);
    expect(LibraryListQuery.safeParse({ kind: 'scorm' }).success).toBe(false);
  });

  it('never answers a package', () => {
    const item = {
      id: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01',
      title: 'Guide',
      description: null,
      content: COACH,
      thumbnailUrl: null,
      usedInCourses: 0,
      archivedAt: null,
      createdAt: '2026-12-23T10:00:00.000Z',
      updatedAt: '2026-12-23T10:00:00.000Z',
    };
    expect(LibraryItem.safeParse(item).success).toBe(true);
    expect(LibraryItem.safeParse({ ...item, content: { kind: 'scorm' } }).success).toBe(false);
  });
});
