import { describe, expect, it } from 'vitest';
import { chartTable, colourSeries, isChartEmpty } from '../chartModel';
import type { ChartDatum, ChartSeries } from '../ChartFrame.types';

const SERIES: ChartSeries[] = [
  { key: 'sessions', label: 'Sessions' },
  { key: 'minutes', label: 'Minutes' },
];

const DATA: ChartDatum[] = [
  { day: 'Mon', sessions: 120, minutes: 1800 },
  { day: 'Tue', sessions: null, minutes: 2100 },
];

describe('colourSeries', () => {
  const palette = ['teal', 'gold', 'lilac'];

  it('takes palette colours in order', () => {
    expect(colourSeries(SERIES, palette).map((s) => s.color)).toEqual(['teal', 'gold']);
  });

  it('keeps a colour the caller set', () => {
    const own = [
      { key: 'a', label: 'A', color: 'mine' },
      { key: 'b', label: 'B' },
    ];
    expect(colourSeries(own, palette).map((s) => s.color)).toEqual(['mine', 'gold']);
  });

  it('wraps around a short palette', () => {
    const many = ['a', 'b', 'c', 'd'].map((key) => ({ key, label: key }));
    expect(colourSeries(many, palette).map((s) => s.color)).toEqual([
      'teal',
      'gold',
      'lilac',
      'teal',
    ]);
  });
});

describe('isChartEmpty', () => {
  it.each([
    { name: 'no rows', data: [], want: true },
    { name: 'only unknowns', data: [{ day: 'Mon', sessions: null, minutes: null }], want: true },
    { name: 'a zero is data', data: [{ day: 'Mon', sessions: 0, minutes: null }], want: false },
    { name: 'values', data: DATA, want: false },
  ])('$name → $want', ({ data, want }) => {
    expect(isChartEmpty(data, SERIES)).toBe(want);
  });
});

describe('chartTable', () => {
  it('builds headers and formatted rows, unknowns as a dash', () => {
    const table = chartTable({
      data: DATA,
      xKey: 'day',
      xLabel: 'Day',
      series: SERIES,
      formatValue: (n) => n.toLocaleString('en-US'),
    });
    expect(table).toEqual({
      headers: ['Day', 'Sessions', 'Minutes'],
      rows: [
        ['Mon', '120', '1,800'],
        ['Tue', '—', '2,100'],
      ],
    });
  });

  it('formats the x value when asked', () => {
    const table = chartTable({
      data: [{ week: 1, sessions: 3, minutes: 4 }],
      xKey: 'week',
      xLabel: 'Week',
      series: SERIES,
      formatX: (x) => `Week ${x}`,
    });
    expect(table.rows[0]).toEqual(['Week 1', '3', '4']);
  });
});
