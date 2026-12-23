import { describe, expect, it } from 'vitest';
import { type ApiError } from '../../errors.js';
import { decodeCursor, decodeMemberCursor, encodeCursor, encodeMemberCursor } from '../cursor.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const made = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

function refusal(cursor: string): ApiError | undefined {
  try {
    decodeCursor(cursor);
    return undefined;
  } catch (err) {
    return err as ApiError;
  }
}

describe('a cursor', () => {
  it('comes back as the position it was made from', () => {
    const position = { sortName: 'first aiders é 東京', id: ID };
    expect(decodeCursor(encodeCursor(position) ?? '')).toEqual(position);
  });

  it('is safe to put in an address', () => {
    expect(encodeCursor({ sortName: 'a/b+c?d&e=f ~', id: ID })).toMatch(/^[\w-]+$/);
  });

  it('is nothing when there is no next page, and no position when none was sent', () => {
    expect(encodeCursor(null)).toBeNull();
    expect(decodeCursor(undefined)).toBeUndefined();
  });

  it('holds only the sort key and the id of a row', () => {
    const cursor = encodeCursor({ sortName: 'mentors', id: ID }) ?? '';
    expect(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))).toEqual(['mentors', ID]);
  });
});

describe('a cursor of a member list', () => {
  it('holds the id of the last person shown and nothing else about them', () => {
    const cursor = encodeMemberCursor({ sortName: 'mina@example.test', id: ID }) ?? '';
    expect(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))).toEqual([ID]);
    expect(decodeMemberCursor(cursor)).toBe(ID);
  });

  it('is nothing when there is no next page, and no person when none was sent', () => {
    expect(encodeMemberCursor(null)).toBeNull();
    expect(decodeMemberCursor(undefined)).toBeUndefined();
  });

  it.each([
    ['a cursor of a list of groups', made(['mentors', ID])],
    ['an id that is not one', made(['x'])],
    ['a bare id', ID],
    ['a statement where the id should be', made([`${ID}'; drop table users; --`])],
  ])('is refused when it is %s', (_, cursor) => {
    expect(() => decodeMemberCursor(cursor)).toThrow('Some of the input is not valid');
  });
});

describe('a cursor nobody handed out', () => {
  it.each([
    ['not base64 at all', '%%%'],
    ['not JSON', Buffer.from('{oops').toString('base64url')],
    ['an object', made({ sortName: 'a', id: ID })],
    ['only a sort key', made(['a'])],
    ['an id that is not one', made(['a', 'x'])],
    ['an organisation added to it', made(['a', ID, ID])],
    ['a number as sort key', made([1, ID])],
    ['a NUL in the sort key, which the database cannot take', made(['a\u0000', ID])],
    ['a sort key longer than any name', made(['a'.repeat(1025), ID])],
    ['a statement where the id should be', made(['a', `${ID}'; drop table groups; --`])],
  ])('is refused when it is %s', (_, cursor) => {
    const failure = refusal(cursor);
    expect(failure?.code).toBe('validation_failed');
    expect(failure?.details).toEqual([
      { path: 'query.cursor', message: 'Not a cursor this list handed out' },
    ]);
  });
});
