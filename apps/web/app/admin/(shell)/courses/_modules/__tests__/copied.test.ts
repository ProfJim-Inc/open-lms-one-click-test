import { describe, expect, it } from 'vitest';
import type { CourseModules } from '../../../../../_api/course-shape';
import { changedTo, savedOf, type DraftItem } from '../draft';
import { asSent, editOf, isStored, reconcile, withChange, type Edit } from '../edit';

const link = (name: string) =>
  ({
    kind: 'link',
    url: `https://learn.example.org/${name}`,
    completionRule: 'on_confirm',
  }) as const;
const HOME = { key: 'm1', title: 'The basics' };
const stored = (revision: number, ...items: [string, string, string][]): CourseModules => ({
  courseId: '22222222-2222-4222-8222-222222222201',
  revision,
  canChange: true,
  modules: [
    {
      id: 'm1',
      title: 'The basics',
      items: items.map(([id, title, name]) => ({
        id,
        title,
        description: null,
        content: link(name),
        started: false,
      })),
    },
  ],
});
const GUIDE: DraftItem = {
  key: 'new-1',
  id: null,
  title: 'Guide',
  description: null,
  content: link('old'),
  started: false,
  libraryItemId: 'library-1',
};
const contents = ({ draft }: Edit) => draft[0]?.items.map(({ title, content }) => [title, content]);

/** Picked and sent, and no answer came. */
const lost = (...items: DraftItem[]): Edit =>
  asSent(
    items.reduce(
      (edit, item) => withChange(edit, { do: 'add_item', home: HOME, item }),
      editOf(stored(1)),
    ),
  );

describe('an item from the library, after a save whose answer was lost', () => {
  it('is not added again when the library changed before the save', () => {
    const { edit, isMerged } = reconcile(lost(GUIDE), stored(2, ['a', 'Guide', 'new']));
    expect(contents(edit)).toEqual([['Guide', link('new')]]);
    expect({ isMerged, isStored: isStored(edit) }).toEqual({ isMerged: false, isStored: true });
  });

  it('is not added again when someone else saved after it, too', () => {
    const theirs = stored(3, ['a', 'Guide', 'new'], ['b', 'Theirs', 'theirs']);
    const { edit, isMerged } = reconcile(lost(GUIDE), theirs);
    expect(isMerged).toBe(true);
    expect(contents(edit)).toEqual([
      ['Guide', link('new')],
      ['Theirs', link('theirs')],
    ]);
  });

  it('keeps the address that the author gave it since', () => {
    const item = changedTo(GUIDE, { ...GUIDE, content: link('mine') });
    const since = withChange(lost(GUIDE), { do: 'change_item', home: HOME, item });
    const { edit } = reconcile(since, stored(2, ['a', 'Guide', 'new']));
    expect(contents(edit)).toEqual([['Guide', link('mine')]]);
    expect(savedOf(edit.draft, edit.base)[0]?.items).toMatchObject([
      { id: 'a', content: link('mine') },
    ]);
  });

  it('is matched one for one, when it was picked twice', () => {
    const twice = lost(GUIDE, { ...GUIDE, key: 'new-2' });
    const both = stored(2, ['a', 'Guide', 'new'], ['b', 'Guide', 'new']);
    const { edit } = reconcile(twice, both);
    expect(isStored(edit)).toBe(true);
    expect(edit.draft[0]?.items).toHaveLength(2);
  });

  it('is matched once, when it was in two saves without an answer', () => {
    const second = { ...GUIDE, key: 'new-2' };
    const twice = asSent(withChange(lost(GUIDE), { do: 'add_item', home: HOME, item: second }));
    const both = stored(2, ['a', 'Guide', 'new'], ['b', 'Guide', 'new']);
    const { edit } = reconcile(twice, both);
    expect(isStored(edit)).toBe(true);
    expect(edit.draft[0]?.items).toHaveLength(2);
  });

  it('is still added when the save never arrived', () => {
    const { edit } = reconcile(lost(GUIDE), stored(2, ['b', 'Theirs', 'theirs']));
    expect(savedOf(edit.draft, edit.base)[0]?.items).toContainEqual(
      expect.objectContaining({ title: 'Guide', libraryItemId: 'library-1' }),
    );
  });
});
