import { describe, expect, it } from 'vitest';
import {
  dayMark,
  isDayDisabled,
  isOutOfBounds,
  pickDay,
  previewAnchor,
  rangeSpan,
  sameRange,
  spanContains,
} from '../rangeModel';
import type { RangeDraft } from '../rangeModel';

const empty: RangeDraft = { start: null, end: null };
const open: RangeDraft = { start: '2026-11-10', end: null };
const full: RangeDraft = { start: '2026-11-10', end: '2026-11-20' };

describe('pickDay', () => {
  it.each([
    ['empty draft starts a range', empty, '2026-11-05', { start: '2026-11-05', end: null }],
    ['later day ends it', open, '2026-11-15', { start: '2026-11-10', end: '2026-11-15' }],
    [
      'earlier day ends it in order',
      open,
      '2026-11-02',
      { start: '2026-11-02', end: '2026-11-10' },
    ],
    ['same day is a one-day range', open, '2026-11-10', { start: '2026-11-10', end: '2026-11-10' }],
    ['a full range starts over', full, '2026-11-25', { start: '2026-11-25', end: null }],
  ])('%s', (_, draft, day, out) => {
    expect(pickDay(draft, day)).toEqual(out);
  });
});

describe('rangeSpan', () => {
  it.each([
    ['nothing picked', empty, null, null],
    [
      'start only, no hover',
      open,
      null,
      { from: '2026-11-10', to: '2026-11-10', previewEnd: null },
    ],
    [
      'hover after start',
      open,
      '2026-11-14',
      { from: '2026-11-10', to: '2026-11-14', previewEnd: '2026-11-14' },
    ],
    [
      'hover before start',
      open,
      '2026-11-03',
      { from: '2026-11-03', to: '2026-11-10', previewEnd: '2026-11-03' },
    ],
    [
      'full range ignores hover',
      full,
      '2026-11-25',
      { from: '2026-11-10', to: '2026-11-20', previewEnd: null },
    ],
  ])('%s', (_, draft, hover, out) => {
    expect(rangeSpan(draft, hover)).toEqual(out);
  });
});

describe('dayMark and spanContains', () => {
  const span = { from: '2026-11-10', to: '2026-11-20', previewEnd: null };
  it.each([
    ['2026-11-09', null],
    ['2026-11-10', 'start'],
    ['2026-11-15', 'middle'],
    ['2026-11-20', 'end'],
    ['2026-11-21', null],
  ])('%s is %s', (day, mark) => {
    expect(dayMark(day, span)).toBe(mark);
  });

  it('marks a one-day span as single', () => {
    expect(dayMark('2026-11-10', { from: '2026-11-10', to: '2026-11-10', previewEnd: null })).toBe(
      'single',
    );
  });

  it('finds the picked day of a preview on either side of the hover', () => {
    expect(previewAnchor({ from: '2026-11-10', to: '2026-11-14', previewEnd: '2026-11-14' })).toBe(
      '2026-11-10',
    );
    expect(previewAnchor({ from: '2026-11-03', to: '2026-11-10', previewEnd: '2026-11-03' })).toBe(
      '2026-11-10',
    );
    expect(previewAnchor(span)).toBeNull();
    expect(previewAnchor(null)).toBeNull();
  });

  it('marks nothing without a span', () => {
    expect(dayMark('2026-11-10', null)).toBeNull();
    expect(spanContains(null, '2026-11-10')).toBe(false);
    expect(spanContains(span, '2026-11-12')).toBe(true);
  });
});

describe('limits', () => {
  const limits = {
    min: '2026-09-01',
    max: '2026-11-18',
    isDateDisabled: (iso: string) => iso === '2026-11-11',
  };

  it.each([
    ['2026-08-31', true, true],
    ['2026-09-01', false, false],
    ['2026-11-11', false, true],
    ['2026-11-18', false, false],
    ['2026-11-19', true, true],
  ])('%s out of bounds %s, disabled %s', (day, out, disabled) => {
    expect(isOutOfBounds(day, limits)).toBe(out);
    expect(isDayDisabled(day, limits)).toBe(disabled);
  });

  it('allows every day without limits', () => {
    expect(isDayDisabled('1999-01-01', {})).toBe(false);
  });
});

describe('sameRange', () => {
  it('compares both ends and treats null as no range', () => {
    expect(sameRange({ start: 'a', end: 'b' }, { start: 'a', end: 'b' })).toBe(true);
    expect(sameRange({ start: 'a', end: 'b' }, { start: 'a', end: null })).toBe(false);
    expect(sameRange(null, { start: 'a', end: 'b' })).toBe(false);
  });
});
