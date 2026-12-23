import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '../csv.js';

describe('a CSV cell', () => {
  it.each([
    ['=1+1', `"'=1+1"`],
    ['+44 20', `"'+44 20"`],
    ['-2', `"'-2"`],
    ['@SUM(A1)', `"'@SUM(A1)"`],
    ['  =1', `"  '=1"`],
    ['\t=1', `"\t'=1"`],
    ['\r\n=1', `"\r\n'=1"`],
    ['\uff1d1', `"'\uff1d1"`],
  ])('keeps %j as text', (value, cell) => {
    expect(csvCell(value)).toBe(cell);
  });

  it.each([
    ['Sales;=1+1', `"Sales;'=1+1"`],
    ['Sales, =1+1', `"Sales, '=1+1"`],
    ['Sales\t=1+1', `"Sales\t'=1+1"`],
    ['Sales\n@A1', `"Sales\n'@A1"`],
    ['Sales"=1+1', `"Sales""'=1+1"`],
  ])('keeps the rest of %j as text where that sign ends a cell', (value, cell) => {
    expect(csvCell(value)).toBe(cell);
  });

  it.each(['Maria Santos', 'maria+test@example.test', 'unit-manager', '/Staff/Editors', 'a = b'])(
    'leaves %j as it is',
    (value) => {
      expect(csvCell(value)).toBe(`"${value}"`);
    },
  );

  it('is quick with a long run of line breaks', () => {
    const breaks = '\n'.repeat(50_000);
    const started = performance.now();
    expect(csvCell(`${breaks}=1`)).toBe(`"${breaks}'=1"`);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('doubles quotes, and is empty for nothing', () => {
    expect(csvCell('the "A" team')).toBe('"the ""A"" team"');
    expect(csvCell(null)).toBe('""');
  });
});

describe('a CSV file', () => {
  it('starts with the UTF-8 mark and ends every line as the standard says', () => {
    expect(toCsv(['Who', 'What'], [['Zo\u00eb', null]])).toBe(
      '\ufeff"Who","What"\r\n"Zo\u00eb",""\r\n',
    );
  });
});
