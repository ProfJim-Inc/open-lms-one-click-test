import { describe, expect, it } from 'vitest';
import { exactText } from '../text.js';

const typed = (value: string): { literal: boolean; value: string } => ({ literal: false, value });

describe('exactText', () => {
  it('drops white space typed at either end and keeps it inside', () => {
    expect(exactText([typed(' \n\t a  b \r\n ')])).toBe('a  b');
    expect(exactText([typed('   ')])).toBe('');
    expect(exactText([typed('')])).toBe('');
  });

  it('keeps white space written as a character reference or in CDATA', () => {
    expect(exactText([typed(' &#32;a&#32; ')])).toBe(' a ');
    expect(exactText([typed(' a '), { literal: true, value: ' b ' }])).toBe('a  b ');
  });

  it('only trims the outer ends of the first and last part', () => {
    expect(exactText([typed(' a '), typed(' b ')])).toBe('a  b');
  });

  // Milliseconds in one pass. A pattern that starts again at every space would take minutes, so
  // the time limit tells the two apart on any machine.
  it('reads a long run of spaces inside the text in one pass', () => {
    const text = `a${' '.repeat(400_000)}b`;
    expect(exactText([typed(text)])).toBe(text);
  }, 30_000);
});
