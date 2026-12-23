import { describe, expect, it } from 'vitest';
import { ApiError } from '../../errors.js';
import { decodeCursor, encodeCursor } from '../cursor.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const forge = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('the page cursor', () => {
  it('comes back as the position it was made from', () => {
    const position = { sortName: 'ada lovelace', id: ID };
    expect(decodeCursor(encodeCursor(position))).toEqual(position);
  });

  it('keeps a name with letters outside ASCII', () => {
    const position = { sortName: 'zoë 北京', id: ID };
    expect(decodeCursor(encodeCursor(position))).toEqual(position);
  });

  it('keeps any id Postgres can hold, not only random ones', () => {
    const position = { sortName: 'a', id: '11111111-1111-1111-1111-111111111111' };
    expect(decodeCursor(encodeCursor(position))).toEqual(position);
  });

  it('is plain enough for a query string', () => {
    expect(encodeCursor({ sortName: 'a/b+c d?&=', id: ID })).toMatch(/^[\w-]+$/);
  });

  it('holds nothing but a sort name and an id, so it cannot name an organisation', () => {
    const inside = JSON.parse(
      Buffer.from(encodeCursor({ sortName: 'a', id: ID }), 'base64url').toString(),
    );
    expect(inside).toEqual(['a', ID]);
  });

  it.each([
    ['not base64 of anything', '!!!'],
    ['not JSON', Buffer.from('nope').toString('base64url')],
    ['an object instead of a pair', forge({ sortName: 'a', id: ID, organisationId: ID })],
    ['a pair with a third value', forge(['a', ID, ID])],
    ['an id that is not a uuid', forge(['a', "' or 1=1 --"])],
    ['a sort name that is not text', forge([{ $gt: '' }, ID])],
    ['a sort name holding a NUL', forge(['a\u0000b', ID])],
    ['a sort name longer than any real one', forge(['a'.repeat(2000), ID])],
  ])('refuses %s as bad input, naming the field', (_what, cursor) => {
    let thrown: unknown;
    try {
      decodeCursor(cursor);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(ApiError);
    expect(thrown).toMatchObject({
      code: 'validation_failed',
      details: [{ path: 'query.cursor', message: expect.any(String) }],
    });
  });
});
