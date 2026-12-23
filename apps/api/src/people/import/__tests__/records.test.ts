import { describe, expect, it } from 'vitest';
import { recordsOf } from '../records.js';

const cellsOf = (text: string, separator = ',') =>
  [...recordsOf(text, separator)].map(({ cells }) => cells);
const linesOf = (text: string) => [...recordsOf(text, ',')].map(({ line }) => line);

describe('recordsOf', () => {
  it.each([
    ['Windows', 'a,b\r\nc,d\r\n'],
    ['Unix', 'a,b\nc,d\n'],
    ['old Mac', 'a,b\rc,d\r'],
    ['no last', 'a,b\nc,d'],
  ])('reads %s line ends', (_what, text) => {
    expect(cellsOf(text)).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it.each([';', '\t'])('splits on %j and keeps commas', (separator) => {
    expect(cellsOf(`a,1${separator}b`, separator)).toEqual([['a,1', 'b']]);
  });

  it.each([
    ['the separator', '"Smith, Ada",b', ['Smith, Ada', 'b']],
    ['a doubled quote', '"Ada ""The"" L",b', ['Ada "The" L', 'b']],
    ['only a doubled quote', '"""",b', ['"', 'b']],
    ['nothing', '"",b', ['', 'b']],
    ['a line break', '"a\r\nb",c', ['a\r\nb', 'c']],
    ['text after it', '"a"x,b', ['ax', 'b']],
  ])('reads a cell in quotes that holds %s', (_what, text, expected) => {
    expect(cellsOf(text)).toEqual([expected]);
  });

  it('takes quotes inside a cell as text', () => {
    expect(cellsOf('Ada "The" L,5"')).toEqual([['Ada "The" L', '5"']]);
  });

  it('keeps empty cells, also the last one', () => {
    expect(cellsOf(',a,,')).toEqual([['', 'a', '', '']]);
  });

  it('leaves out lines with nothing in them', () => {
    expect(cellsOf('a\n\n , \n;\nb\n\n')).toEqual([['a'], [';'], ['b']]);
  });

  it('says on which line of the file each record starts', () => {
    expect(linesOf('a\n\n"b\nb"\r\nc\n')).toEqual([1, 3, 5]);
  });

  it('refuses a quote that is never closed, and names its line only', () => {
    let fault: unknown;
    try {
      cellsOf('a\n"secret,b\nc');
    } catch (err) {
      fault = err;
    }
    expect(fault).toMatchObject({
      code: 'validation_failed',
      details: [{ path: 'file.quotes', message: expect.stringContaining('line 2') }],
    });
    expect(JSON.stringify(fault)).not.toContain('secret');
  });
});
