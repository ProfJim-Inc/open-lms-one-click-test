import type { ImportRow } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { REASONS } from '../../_copy/import';
import { csvText, hasMarks, leftOutRows } from '../csv-file';

const ROW: ImportRow = {
  line: 7,
  email: 'anna at example',
  displayName: 'Kowalski, Anna',
  team: 'Sales',
  role: 'Learner',
  outcome: 'refused',
  reason: 'invalid_email',
};

describe('a CSV file to save', () => {
  it('starts with the mark that tells Excel it is UTF-8', () => {
    expect(csvText([['name']])).toBe('\uFEFFname\r\n');
  });

  it('puts quotes around a cell that needs them, and doubles those inside', () => {
    expect(csvText([['Kowalski, Anna', 'the "boss"', 'two\nlines', 'plain']])).toBe(
      '\uFEFF"Kowalski, Anna","the ""boss""","two\nlines",plain\r\n',
    );
  });

  it.each(['=1+1', '+1', '-1', '@sum'])('never writes %s as a formula', (cell) => {
    expect(csvText([[cell]])).toBe(`\uFEFF'${cell}\r\n`);
  });

  it('gives each left-out line with its number and reason, and what it said', () => {
    expect(leftOutRows([ROW])).toEqual([
      ['line', 'reason', 'name', 'email', 'team', 'role'],
      ['7', REASONS.invalid_email, 'Kowalski, Anna', 'anna at example', 'Sales', 'Learner'],
    ]);
  });

  it('knows whether a line gets a mark a person has to take out again', () => {
    expect(hasMarks([ROW])).toBe(false);
    expect(hasMarks([ROW, { ...ROW, displayName: '-Anna' }])).toBe(true);
  });
});
