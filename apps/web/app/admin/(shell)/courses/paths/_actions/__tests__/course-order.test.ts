import { MAX_PATH_COURSES } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { changedOrder } from '../course-order';

const ids = ['a', 'b', 'c'];

describe('the courses of a path after one change', () => {
  it.each([
    ['up', 'c', 'b', ['a', 'c', 'b']],
    ['down', 'a', 'c', ['b', 'a', 'c']],
    ['to the end', 'a', null, ['b', 'c', 'a']],
    ['to where it is', 'b', 'c', ['a', 'b', 'c']],
    ['in front of itself', 'b', 'b', ['a', 'b', 'c']],
    ['in front of one that was taken out meanwhile', 'a', 'gone', ['b', 'c', 'a']],
    ['after it was taken out meanwhile', 'gone', 'a', ['a', 'b', 'c']],
  ])('moved %s', (_how, courseId, before, expected) => {
    expect(changedOrder(ids, { kind: 'move', courseId, before })).toEqual(expected);
  });

  it('adds to the end in the order chosen, and never one twice', () => {
    expect(changedOrder(ids, { kind: 'add', courseIds: ['e', 'b', 'd'] })).toEqual([
      ...ids,
      'e',
      'd',
    ]);
  });

  it('takes one out', () => {
    expect(changedOrder(ids, { kind: 'remove', courseId: 'b' })).toEqual(['a', 'c']);
  });

  it('refuses more than a path can hold', () => {
    const full = Array.from({ length: MAX_PATH_COURSES }, (_unused, n) => String(n));
    expect(changedOrder(full, { kind: 'add', courseIds: ['one more'] })).toBeNull();
    expect(changedOrder(full, { kind: 'add', courseIds: ['0'] })).toEqual(full);
  });
});
