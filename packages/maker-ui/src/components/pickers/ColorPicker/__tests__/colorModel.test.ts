import { describe, expect, it } from 'vitest';
import {
  contrastCheck,
  contrastRatio,
  hexToRgb,
  parseHex,
  pushRecent,
  relativeLuminance,
  sameColour,
} from '../colorModel';

describe('parseHex', () => {
  it.each([
    ['#10515A', '#10515A'],
    ['10515a', '#10515A'],
    ['  #10515a ', '#10515A'],
    ['#fff', '#FFFFFF'],
    ['abc', '#AABBCC'],
    ['#10515', null],
    ['#10515AA', null],
    ['#GG0000', null],
    ['', null],
    ['#', null],
    ['rgb(0,0,0)', null],
  ])('%j → %s', (text, out) => {
    expect(parseHex(text)).toBe(out);
  });
});

describe('hexToRgb and relativeLuminance', () => {
  it('splits channels', () => {
    expect(hexToRgb('#10515A')).toEqual([16, 81, 90]);
  });

  it.each([
    ['#000000', 0],
    ['#FFFFFF', 1],
  ])('%s has luminance %d', (hex, lum) => {
    expect(relativeLuminance(hex)).toBeCloseTo(lum, 6);
  });
});

describe('contrastRatio (WCAG 2.2)', () => {
  it.each([
    ['#000000', '#FFFFFF', 21],
    ['#FFFFFF', '#FFFFFF', 1],
    ['#767676', '#FFFFFF', 4.54],
    ['#777777', '#FFFFFF', 4.48],
    ['#10515A', '#FFFFFF', 8.95],
    ['#C9B4FF', '#272234', 8.39],
    ['#949494', '#FFFFFF', 3.03],
  ])('%s on %s is %d:1', (fg, bg, ratio) => {
    expect(contrastRatio(fg, bg)).toBeCloseTo(ratio, 2);
    expect(contrastRatio(bg, fg)).toBeCloseTo(ratio, 2);
  });
});

describe('contrastCheck', () => {
  it.each([
    ['#767676', '#FFFFFF', 4.5, true],
    ['#777777', '#FFFFFF', 4.5, false],
    ['#9085AE', '#272234', 4.5, true],
    ['#949494', '#FFFFFF', 3, true],
    ['#949494', '#FFFFFF', 4.5, false],
  ])('%s on %s against %d passes %s', (fg, bg, minimum, passes) => {
    expect(contrastCheck(fg, bg, minimum).passes).toBe(passes);
  });

  it('never rounds a near miss up to a pass', () => {
    const check = contrastCheck('#777777', '#FFFFFF', 4.48);
    expect(check.ratio).toBeLessThan(4.4781);
    expect(contrastCheck('#777777', '#FFFFFF', 4.479).passes).toBe(false);
  });
});

describe('sameColour and pushRecent', () => {
  it('compares colours whatever the case or shorthand', () => {
    expect(sameColour('#fff', '#FFFFFF')).toBe(true);
    expect(sameColour('#10515a', '#10515B')).toBe(false);
    expect(sameColour('nope', 'nope')).toBe(false);
  });

  it('puts the newest colour first, without duplicates, up to the limit', () => {
    expect(pushRecent(['#AAAAAA', '#BBBBBB'], '#bbbbbb', 3)).toEqual(['#BBBBBB', '#AAAAAA']);
    expect(pushRecent(['#AAAAAA', '#BBBBBB', '#CCCCCC'], '#DDDDDD', 3)).toEqual([
      '#DDDDDD',
      '#AAAAAA',
      '#BBBBBB',
    ]);
    expect(pushRecent(['#AAAAAA'], 'nope', 3)).toEqual(['#AAAAAA']);
  });

  it('drops duplicates already in the list, keeping the order of the rest', () => {
    expect(pushRecent(['#fff', '#FFFFFF', '#AAAAAA', '#aaa'], '#000', 8)).toEqual([
      '#000000',
      '#FFFFFF',
      '#AAAAAA',
    ]);
  });
});
