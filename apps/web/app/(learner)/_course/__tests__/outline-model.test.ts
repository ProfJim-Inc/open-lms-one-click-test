import { describe, expect, it } from 'vitest';
import { attemptProgress } from '../../../../test/learning';
import { changed, ITEMS, only, outline } from '../../../../test/outline';
import { doneIn, isSingle, itemsOf, placeOf, withAttemptAt } from '../outline-model';

const DONE = '2026-12-06T10:00:00.000Z';
const titles = (itemId: string) => {
  const place = placeOf(outline(), itemId);
  return place && [place.previous?.title, place.module.title, place.number, place.next?.title];
};

describe('where an item is in its course', () => {
  it('goes on from one module to the next, and ends at both ends', () => {
    expect(titles(ITEMS.welcome)).toEqual([undefined, 'The basics', 1, 'Price objections']);
    expect(titles(ITEMS.objections)).toEqual(['Welcome', 'The basics', 2, 'Our pricing page']);
    expect(titles(ITEMS.game)).toEqual(['Our pricing page', 'Practice', 2, undefined]);
  });

  it('is nowhere once the item was taken out', () => {
    expect(placeOf(only(ITEMS.welcome), ITEMS.game)).toBeNull();
  });

  it('steps over a module that holds nothing', () => {
    const [basics, practice] = outline().modules;
    const modules = [
      { ...basics!, items: basics!.items.slice(0, 1) },
      { ...basics!, id: 'empty', items: [] },
      practice!,
    ];
    expect(placeOf(outline({ modules }), ITEMS.welcome)?.next?.title).toBe('Our pricing page');
  });
});

describe('what the server says of one item', () => {
  const after = (itemId: string, completedAt: string | null) =>
    placeOf(withAttemptAt(outline(), itemId, attemptProgress({ completedAt })), itemId)?.item.state;

  it('changes that item and no other', () => {
    expect(after(ITEMS.pricing, null)).toBe('in_progress');
    expect(after(ITEMS.pricing, DONE)).toBe('completed');
    const now = withAttemptAt(outline(), ITEMS.pricing, attemptProgress({ completedAt: DONE }));
    expect(doneIn(itemsOf(now))).toBe(2);
    expect(now.state).toBe('in_progress');
  });

  it('never takes a completion back', () => {
    expect(after(ITEMS.welcome, null)).toBe('completed');
  });
});

it('knows a course of one item, whatever modules it has', () => {
  expect(isSingle(outline())).toBe(false);
  expect(isSingle(changed(outline(), (item) => (item.id === ITEMS.game ? item : null)))).toBe(true);
});
