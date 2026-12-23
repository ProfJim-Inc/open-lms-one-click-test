import type { ShownContent } from '../../../../_api/course-shape';
import { saysTheSame, type Draft, type DraftItem } from './draft';
import type { Edit } from './edit';

const itemsOf = (draft: Draft): DraftItem[] => draft.flatMap(({ items }) => items);

const isCopyOf = (picked: DraftItem, stored: DraftItem): boolean =>
  picked.title === stored.title &&
  picked.description === stored.description &&
  picked.content.kind === stored.content.kind;

/** What was picked from the library and sent, by key, as the server copied it. */
function contentsIn({ base, sent }: Edit, stored: Draft): Map<string, ShownContent> {
  const known = new Set(itemsOf(base).map(({ key }) => key));
  const added = itemsOf(stored).filter(({ key }) => !known.has(key));
  const contents = new Map<string, ShownContent>();
  const picked = sent
    .flatMap(({ draft }) => itemsOf(draft))
    .filter(({ id, libraryItemId }) => id === null && libraryItemId !== undefined);
  // What is the same to the letter goes first, so it is not taken for a copy of something else.
  for (const same of [saysTheSame, isCopyOf]) {
    for (const item of picked) {
      // An item can be in several saves without an answer, and is stored once.
      const at = contents.has(item.key) ? -1 : added.findIndex((one) => same(item, one));
      const [copy] = at < 0 ? [] : added.splice(at, 1);
      if (copy) {
        contents.set(item.key, copy.content);
      }
    }
  }
  return contents;
}

/**
 * The library may have changed between picking an item and saving it, and the server copies what is
 * there at the save. When its answer was lost, that copy is what the item is here too. Otherwise
 * it would look like someone else's, and be added a second time.
 */
export function asCopied(edit: Edit, stored: Draft): Edit {
  const contents = contentsIn(edit, stored);
  if (contents.size === 0) {
    return edit;
  }
  const put = (_name: string, one: unknown): unknown => {
    const row = one as Partial<DraftItem> | null;
    const content = row?.libraryItemId && row.key ? contents.get(row.key) : undefined;
    return content ? { ...row, content } : one;
  };
  return JSON.parse(JSON.stringify(edit), put) as Edit;
}
