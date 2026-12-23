import { describe, expect, it } from 'vitest';
import {
  isDecimal,
  isDecimalInRange,
  isIdentifier,
  isIntegerInRange,
  isString255,
  isString4096,
  isTime,
  isTimespan,
} from '../datatypes.js';

describe('CMIDecimal (RTE 3.4.5)', () => {
  it.each([
    '0',
    '2',
    '2.2',
    '-2.2',
    '85.7',
    '100',
    '0.5',
    '.5',
    '85.',
    '007',
    '-0',
    '123456789.25',
  ])('accepts %s', (value) => {
    expect(isDecimal(value)).toBe(true);
  });

  it.each([
    '',
    ' ',
    'eighty five',
    '85 ',
    ' 85',
    '+5',
    '1e2',
    '1,5',
    '--1',
    '1.2.3',
    '.',
    '-',
    '-.',
    '0x10',
    'NaN',
    'Infinity',
    '５',
  ])('refuses %j', (value) => {
    expect(isDecimal(value)).toBe(false);
  });

  it('refuses a decimal longer than 255 characters', () => {
    expect(isDecimal('1'.repeat(255))).toBe(true);
    expect(isDecimal('1'.repeat(256))).toBe(false);
  });

  it('checks a range inclusively', () => {
    expect(isDecimalInRange('0', 0, 100)).toBe(true);
    expect(isDecimalInRange('100', 0, 100)).toBe(true);
    expect(isDecimalInRange('100.0', 0, 100)).toBe(true);
    expect(isDecimalInRange('100.01', 0, 100)).toBe(false);
    expect(isDecimalInRange('-0.01', 0, 100)).toBe(false);
    expect(isDecimalInRange('-0', 0, 100)).toBe(true);
    expect(isDecimalInRange('abc', 0, 100)).toBe(false);
  });
});

describe('CMIInteger and CMISInteger (RTE 3.4.5)', () => {
  it('accepts whole numbers inside the range, inclusive', () => {
    expect(isIntegerInRange('0', 0, 65536)).toBe(true);
    expect(isIntegerInRange('65536', 0, 65536)).toBe(true);
    expect(isIntegerInRange('-32768', -32768, 32768)).toBe(true);
    expect(isIntegerInRange('32768', -32768, 32768)).toBe(true);
    expect(isIntegerInRange('007', 0, 100)).toBe(true);
  });

  it.each([
    '65537',
    '-1',
    '1.0',
    '1.5',
    '',
    ' 1',
    '1 ',
    '+1',
    '1e1',
    'one',
    '99999999999999999999',
  ])('refuses %j for 0 to 65536', (value) => {
    expect(isIntegerInRange(value, 0, 65536)).toBe(false);
  });

  it('refuses a signed value outside the range', () => {
    expect(isIntegerInRange('-32769', -32768, 32768)).toBe(false);
    expect(isIntegerInRange('32769', -32768, 32768)).toBe(false);
  });
});

describe('CMIIdentifier (RTE 3.4.5)', () => {
  it.each(['a', 'Joe_Student1', 'JS-2000', 'obj.1', 'urn:x:1', 'a'.repeat(255)])(
    'accepts %s',
    (value) => {
      expect(isIdentifier(value)).toBe(true);
    },
  );

  it.each(['', ' ', 'a b', 'a\tb', 'a\nb', ' a', 'a ', 'a\u0000', 'café', 'a'.repeat(256)])(
    'refuses %j',
    (value) => {
      expect(isIdentifier(value)).toBe(false);
    },
  );
});

describe('CMIString255 and CMIString4096 (RTE 3.4.5)', () => {
  it('accepts up to the limit and refuses one more', () => {
    expect(isString255('')).toBe(true);
    expect(isString255('x'.repeat(255))).toBe(true);
    expect(isString255('x'.repeat(256))).toBe(false);
    expect(isString4096('x'.repeat(4096))).toBe(true);
    expect(isString4096('x'.repeat(4097))).toBe(false);
  });

  it('accepts text outside ASCII, new lines included', () => {
    expect(isString255('Zoë Müller\nnext line')).toBe(true);
  });
});

describe('CMITime (RTE 3.4.5)', () => {
  it.each(['00:00:00', '23:59:59', '12:30:45.5', '12:30:45.45', '09:05:01'])(
    'accepts %s',
    (value) => {
      expect(isTime(value)).toBe(true);
    },
  );

  it.each([
    '',
    '24:00:00',
    '12:60:00',
    '12:00:60',
    '1:00:00',
    '012:00:00',
    '12:0:00',
    '12:00:0',
    '12:00',
    '12:00:00.',
    '12:00:00.123',
    '12:00:00 ',
    '12-00-00',
    'noon',
  ])('refuses %j', (value) => {
    expect(isTime(value)).toBe(false);
  });
});

describe('CMITimespan (RTE 3.4.5)', () => {
  it.each([
    '00:00:00',
    '0000:00:00.00',
    '0010:34:34.56',
    '05:15:00',
    '01:27:45.5',
    '9999:59:59.99',
    '123:00:00',
    '00:99:99',
  ])('accepts %s', (value) => {
    expect(isTimespan(value)).toBe(true);
  });

  it.each([
    '',
    '0:00:00',
    '00000:00:00',
    '00:0:00',
    '00:000:00',
    '00:00:0',
    '00:00',
    '00:00:00.',
    '00:00:00.123',
    '00:00:00 ',
    ' 00:00:00',
    '-01:00:00',
    'PT1H',
    '1h',
  ])('refuses %j', (value) => {
    expect(isTimespan(value)).toBe(false);
  });
});
