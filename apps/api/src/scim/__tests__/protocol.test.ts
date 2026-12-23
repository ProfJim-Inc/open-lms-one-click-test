import { describe, it, expect } from 'vitest';
import { equalityFilter, listQuery, patchOperations } from '../protocol.js';

describe('SCIM request parsing', () => {
  it('decodes quoted filter values without treating data as operators', () => {
    expect(equalityFilter('  UserName EQ "a\\" eq \\"b"  ')).toEqual({
      attribute: 'username',
      value: 'a" eq "b',
    });
    expect(equalityFilter('emails[type EQ "Work"].value eq "a@example.test"')).toEqual({
      attribute: 'emails[type eq "work"].value',
      value: 'a@example.test',
    });
  });
  it.each([
    'userName eq a',
    'userName co "a"',
    'userName eq "a" or x eq "b"',
    'userName eq "\\q"',
    'userName eq "\\u0000"',
  ])('rejects %s as invalidFilter', (filter) => {
    expect(() => equalityFilter(filter)).toThrow(
      expect.objectContaining({ scimType: 'invalidFilter' }),
    );
  });
  it('normalises bounds and refuses ambiguous pagination', () => {
    expect(listQuery({ count: '-2', startIndex: '-1' })).toMatchObject({ count: 0, startIndex: 1 });
    expect(listQuery({ count: '1500' })).toMatchObject({ count: 100, startIndex: 1 });
    expect(() => listQuery({ count: ['2', '3'] })).toThrow();
    expect(() => listQuery({ startIndex: '1.5' })).toThrow();
  });
  it('recognises mixed-case operations and rejects malformed PatchOp messages', () => {
    expect(
      patchOperations({ Operations: [{ op: 'RePlace', value: { active: 'False' } }] }),
    ).toEqual([{ op: 'replace', value: { active: 'False' } }]);
    for (const body of [
      { Operations: [] },
      { Operations: [{ op: 'move', path: 'name' }] },
      { Operations: [{ op: 'remove' }] },
      { Operations: [{ op: 'add', path: 'active' }] },
    ]) {
      expect(() => patchOperations(body)).toThrow();
    }
  });
});
