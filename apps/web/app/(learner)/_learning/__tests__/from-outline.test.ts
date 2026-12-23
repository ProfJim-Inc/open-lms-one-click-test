import { describe, expect, it } from 'vitest';
import { attemptProgress, COURSE_ID } from '../../../../test/learning';
import { changed, ITEMS, only, outline } from '../../../../test/outline';
import { toCourse } from '../from-outline';
import { nextItemOf, progressOf } from '../model';

describe('a course of the API on the course screen', () => {
  it('keeps the modules, says what each item is, and links to its page', () => {
    const { modules, summary } = toCourse(outline(), 'About selling.');
    expect(summary).toBe('About selling.');
    expect(modules.map(({ title, items }) => [title, items.length])).toEqual([
      ['The basics', 2],
      ['Practice', 2],
    ]);
    expect(modules[0]?.items[1]).toEqual({
      id: ITEMS.objections,
      title: 'Price objections',
      kind: 'Video · 12 min',
      done: false,
      started: false,
      href: `/courses/${COURSE_ID}/items/${ITEMS.objections}`,
    });
  });

  it('locks nothing: items open in any order', () => {
    const waits = toCourse(outline(), null).modules.map(({ opensAfter }) => opensAfter);
    expect(waits).toEqual([null, null]);
  });

  it('shows the progress the server counts, not one of its own', () => {
    const half = outline({ attempt: attemptProgress({ progress: 0.5 }) });
    expect(progressOf(toCourse(half, null))).toEqual({ done: 1, total: 4, percent: 50 });
  });

  it('stays at all of it once completed, also when an item was added', () => {
    const completedAt = '2026-12-08T09:00:00.000Z';
    const course = toCourse(outline({ state: 'completed', completedAt }), null);
    expect(course).toMatchObject({ percent: 100, finishedOn: completedAt });
  });

  it('carries on with an item already begun before one that is not', () => {
    const begun = changed(outline(), (item) =>
      item.id === ITEMS.game ? { ...item, state: 'in_progress' } : item,
    );
    expect(nextItemOf(toCourse(outline(), null))?.id).toBe(ITEMS.objections);
    expect(nextItemOf(toCourse(begun, null))?.id).toBe(ITEMS.game);
  });

  it('leaves out a module that holds nothing yet', () => {
    const { modules } = toCourse(only(ITEMS.welcome), null);
    expect(modules.map(({ title }) => title)).toEqual(['The basics']);
  });
});
