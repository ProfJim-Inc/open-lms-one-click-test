import { describe, expect, it } from 'vitest';
import {
  activePresetId,
  clampRange,
  defaultDateRangePresets,
  fixedRange,
  lastDays,
} from '../presets';

const today = '2026-11-18';

describe('preset ranges', () => {
  it('counts last N days including today', () => {
    expect(lastDays('7', 'Last 7 days', 7).range(today)).toEqual({
      start: '2026-11-12',
      end: today,
    });
    expect(lastDays('30', 'Last 30 days', 30).range(today)).toEqual({
      start: '2026-10-20',
      end: today,
    });
  });

  it('returns a fixed range whatever today is', () => {
    const term = { start: '2026-09-01', end: '2026-12-18' };
    expect(fixedRange('term', 'This term', term).range(today)).toEqual(term);
  });

  it('offers This term only when a term is given', () => {
    expect(defaultDateRangePresets().map((p) => p.label)).toEqual(['Last 7 days', 'Last 30 days']);
    const withTerm = defaultDateRangePresets({ term: { start: '2026-09-01', end: '2026-12-18' } });
    expect(withTerm.map((p) => p.label)).toEqual(['Last 7 days', 'Last 30 days', 'This term']);
  });
});

describe('clampRange', () => {
  it.each([
    [{ start: '2026-11-01', end: '2026-11-30' }, {}, { start: '2026-11-01', end: '2026-11-30' }],
    [
      { start: '2026-09-01', end: '2026-12-18' },
      { max: today },
      { start: '2026-09-01', end: today },
    ],
    [
      { start: '2026-08-01', end: '2026-11-30' },
      { min: '2026-09-01', max: today },
      { start: '2026-09-01', end: today },
    ],
    [{ start: '2026-12-01', end: '2026-12-18' }, { max: today }, null],
  ])('%o within %o', (range, limits, out) => {
    expect(clampRange(range, limits)).toEqual(out);
  });
});

describe('activePresetId', () => {
  const presets = defaultDateRangePresets();
  it.each([
    [{ start: '2026-11-12', end: today }, '7'],
    [{ start: '2026-10-20', end: today }, '30'],
    [{ start: '2026-11-01', end: '2026-11-30' }, null],
    [{ start: '2026-11-12', end: null }, null],
  ])('%o → %s', (draft, id) => {
    expect(activePresetId(presets, draft, today, {})).toBe(id);
  });
});
