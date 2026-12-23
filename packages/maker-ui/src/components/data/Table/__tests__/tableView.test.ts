import { describe, expect, it } from 'vitest';
import { cellAlign, tableView } from '../tableView';

describe('tableView', () => {
  it.each([
    {
      name: 'loading wins over rows',
      input: { loading: true, error: null, rowCount: 3 },
      want: 'loading',
    },
    {
      name: 'loading wins over an error',
      input: { loading: true, error: { message: 'x' }, rowCount: 0 },
      want: 'loading',
    },
    {
      name: 'error wins over rows',
      input: { loading: false, error: { message: 'x' }, rowCount: 3 },
      want: 'error',
    },
    {
      name: 'no rows is empty',
      input: { loading: false, error: null, rowCount: 0 },
      want: 'empty',
    },
    { name: 'rows', input: { loading: false, error: undefined, rowCount: 2 }, want: 'rows' },
  ])('$name', ({ input, want }) => {
    expect(tableView(input)).toBe(want);
  });
});

describe('cellAlign', () => {
  it.each([
    { align: undefined, want: 'start' },
    { align: 'start' as const, want: 'start' },
    { align: 'end' as const, want: 'end' },
    { align: 'center' as const, want: 'center' },
  ])('$align → $want', ({ align, want }) => {
    expect(cellAlign(align)).toBe(want);
  });
});
