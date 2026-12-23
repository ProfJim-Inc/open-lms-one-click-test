import { describe, expect, it } from 'vitest';
import { clampPage, pageCount, pageKeepingRow, pageWindow } from '../pageModel';
import { defaultPaginationLabels as labels } from '../paginationLabels';

describe('pageCount', () => {
  it.each([
    [0, 10, 1],
    [1, 10, 1],
    [10, 10, 1],
    [11, 10, 2],
    [46, 10, 5],
    [46, 25, 2],
    [46, 50, 1],
    [5, 0, 5],
  ])('total %i at %i per page is %i pages', (total, size, pages) => {
    expect(pageCount(total, size)).toBe(pages);
  });
});

describe('clampPage', () => {
  it.each([
    [0, 5, 1],
    [-3, 5, 1],
    [2.7, 5, 2],
    [9, 5, 5],
    [Number.NaN, 5, 1],
    [40, null, 40],
  ] as const)('page %d of %s clamps to %i', (page, pages, out) => {
    expect(clampPage(page, pages)).toBe(out);
  });
});

describe('pageWindow and its text', () => {
  it.each([
    {
      page: 1,
      pageSize: 10,
      total: 46,
      from: 1,
      to: 10,
      prev: false,
      next: true,
      range: 'Showing 1–10 of 46',
      text: 'Page 1 of 5',
    },
    {
      page: 3,
      pageSize: 10,
      total: 46,
      from: 21,
      to: 30,
      prev: true,
      next: true,
      range: 'Showing 21–30 of 46',
      text: 'Page 3 of 5',
    },
    {
      page: 5,
      pageSize: 10,
      total: 46,
      from: 41,
      to: 46,
      prev: true,
      next: false,
      range: 'Showing 41–46 of 46',
      text: 'Page 5 of 5',
    },
    {
      page: 9,
      pageSize: 25,
      total: 46,
      from: 26,
      to: 46,
      prev: true,
      next: false,
      range: 'Showing 26–46 of 46',
      text: 'Page 2 of 2',
    },
    {
      page: 1,
      pageSize: 50,
      total: 46,
      from: 1,
      to: 46,
      prev: false,
      next: false,
      range: 'Showing 1–46 of 46',
      text: 'Page 1 of 1',
    },
    {
      page: 1,
      pageSize: 10,
      total: 0,
      from: 0,
      to: 0,
      prev: false,
      next: false,
      range: '',
      text: 'Page 1 of 1',
    },
    {
      page: 2,
      pageSize: 10,
      total: 12_480,
      from: 11,
      to: 20,
      prev: true,
      next: true,
      range: 'Showing 11–20 of 12,480',
      text: 'Page 2 of 1,248',
    },
    {
      page: 2,
      pageSize: 10,
      total: null,
      from: 11,
      to: 20,
      prev: true,
      next: true,
      range: '—',
      text: 'Page 2',
    },
  ])('page $page × $pageSize of $total', ({ page, pageSize, total, ...want }) => {
    const w = pageWindow({ page, pageSize, total });
    expect([w.from, w.to, w.hasPrevious, w.hasNext]).toEqual([
      want.from,
      want.to,
      want.prev,
      want.next,
    ]);
    expect(labels.range(w)).toBe(want.range);
    expect(labels.page(w)).toBe(want.text);
  });

  it('ends an unknown total when there is no next page', () => {
    expect(pageWindow({ page: 4, pageSize: 10, total: null }, false).hasNext).toBe(false);
  });
});

describe('pageKeepingRow', () => {
  it.each([
    [1, 25, 1],
    [21, 25, 1],
    [26, 25, 2],
    [41, 10, 5],
    [0, 10, 1],
  ])('row %i at %i per page is on page %i', (row, size, page) => {
    expect(pageKeepingRow(row, size)).toBe(page);
  });
});
