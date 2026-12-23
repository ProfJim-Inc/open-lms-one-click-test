import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { type ZodType } from 'zod';
import { ApiError } from '../../errors.js';
import { decodeCursor, encodeCursor, PersonCursor, personCursor, UnitCursor } from '../cursor.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';

const refusal = (text: string, shape: ZodType = UnitCursor) => {
  try {
    decodeCursor(shape, text);
    return 'accepted';
  } catch (err) {
    return err instanceof ApiError ? { code: err.code, details: err.details } : err;
  }
};

describe('a cursor', () => {
  it('comes back as the position it was made from', () => {
    const position = { name: 'Séverine & "co" / ünits', id: ID };

    expect(decodeCursor(UnitCursor, encodeCursor(position))).toEqual(position);
  });

  it('is text that needs no escaping in an address', () => {
    expect(encodeCursor({ name: '??>>~~ é', id: ID })).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('is nothing when none was sent', () => {
    expect(decodeCursor(UnitCursor, undefined)).toBeUndefined();
  });

  it('holds the whole name and the id of the last person, when the name fits', () => {
    const text = personCursor({ name: 'Ada', id: ID });

    expect(decodeCursor(PersonCursor, text)).toEqual({ name: 'Ada', id: ID });
  });

  it('keeps a person without a name', () => {
    expect(decodeCursor(PersonCursor, personCursor({ name: null, id: ID }))).toEqual({
      name: null,
      id: ID,
    });
  });

  it.each([
    ['too long', 'b'.repeat(6000)],
    ['made of what JSON has to escape', '"\\\u0001'.repeat(2000)],
    ['made of characters outside the basic plane', '\u{1F600}'.repeat(2000)],
  ])('holds the beginning of a name %s and which name it was', (_what, name) => {
    const text = personCursor({ name, id: ID });
    const held = decodeCursor(PersonCursor, text);

    expect(text.length).toBeLessThan(2500);
    expect(name.startsWith(held?.name ?? 'x')).toBe(true);
    expect(held?.whole).toBe(createHash('sha256').update(name).digest('hex'));
  });

  it('never cuts a character in two', () => {
    const held = decodeCursor(
      PersonCursor,
      personCursor({ name: '\u{1F600}'.repeat(2000), id: ID }),
    );

    expect([...(held?.name ?? '')].every((character) => character === '\u{1F600}')).toBe(true);
  });

  it.each([
    ['no name', { id: ID }],
    ['an id that is not an id', { name: 'a', id: '1' }],
    ['a whole that is not a hash', { name: 'a', id: ID, whole: 'x' }],
    ['a name over 1500 characters', { name: 'a'.repeat(1501), id: ID }],
  ])('refuses a cursor for people with %s', (_what, position) => {
    const text = encodeCursor(position);

    expect(() => decodeCursor(PersonCursor, text)).toThrow('Some of the input is not valid');
  });

  it.each([
    ['text that is not base64', '%%%'],
    ['text that is not JSON', Buffer.from('not json').toString('base64url')],
    ['a bare value', encodeCursor(['a', ID])],
    ['no id', encodeCursor({ name: 'a' })],
    ['an id that is not an id', encodeCursor({ name: 'a', id: "' or 1=1 --" })],
    ['a name that is not text', encodeCursor({ name: { $gt: '' }, id: ID })],
    ['no name for a unit', encodeCursor({ name: null, id: ID })],
    ['a NUL in the name', encodeCursor({ name: 'a\u0000', id: ID })],
    ['a name over 1000 characters', encodeCursor({ name: 'a'.repeat(1001), id: ID })],
    ['a field beyond the sort key', encodeCursor({ name: 'a', id: ID, organisationId: ID })],
  ])('is refused as bad input for %s', (_case, text) => {
    expect(refusal(text)).toEqual({
      code: 'validation_failed',
      details: [{ path: 'query.cursor', message: 'This is not a cursor this list gave out' }],
    });
  });
});
