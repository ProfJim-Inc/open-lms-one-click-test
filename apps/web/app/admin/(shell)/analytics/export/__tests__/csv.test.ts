import { describe, expect, it } from 'vitest';
import { toCsv } from '../csv';

const line = (...cells: (string | number | null)[]) => toCsv([cells]).slice(1).trimEnd();

describe('a CSV file', () => {
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1', '\n=1', '  =1', '\uFF1D1', '\uFF0B1'])(
    'keeps %j as text, never a formula',
    (name) => {
      expect(line(name)).toBe(`"'${name}"`);
    },
  );

  it('leaves ordinary names as they are', () => {
    expect(line('Sales & support - EMEA', 'a=b')).toBe('"Sales & support - EMEA","a=b"');
  });

  it('keeps commas, quotes and line breaks inside their cell', () => {
    expect(line('a,b', 'say "hi"', 'x\ny')).toBe('"a,b","say ""hi""","x\ny"');
  });

  it('writes counts as numbers and nothing as an empty cell', () => {
    expect(line('a', 12, null, 0)).toBe('"a",12,,0');
  });

  it('starts with the mark that tells Excel it is UTF-8, one line for each row', () => {
    expect(toCsv([['é'], ['b']])).toBe('\uFEFF"é"\r\n"b"\r\n');
  });
});
