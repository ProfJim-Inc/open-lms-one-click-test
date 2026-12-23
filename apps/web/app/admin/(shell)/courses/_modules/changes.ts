import { MAX_COURSE_ITEMS, MAX_COURSE_MODULES, MAX_MODULE_ITEMS } from '@open-lms/contracts';
import {
  changedTo,
  isPackage,
  sameItem,
  type Draft,
  type DraftItem,
  type DraftModule,
} from './draft';

/** A place for an item: a module, and how many of its items come before. */
export interface Place {
  moduleKey: string;
  index: number;
}

/** The module an item belongs in, with its name in case it has to be made again. */
export type Home = Pick<DraftModule, 'key' | 'title'>;

/** One thing a person did to the list. Kept as data, so it can be done again on a newer list. */
export type Change =
  | { do: 'add_module'; module: DraftModule }
  | { do: 'rename_module'; key: string; title: string }
  | { do: 'move_module'; key: string; index: number }
  /** `holding`: the items it had, which go with it. */
  | { do: 'remove_module'; key: string; holding: readonly DraftItem[] }
  | { do: 'add_item'; home: Home; item: DraftItem }
  | { do: 'change_item'; home: Home; item: DraftItem }
  | { do: 'move_item'; key: string; place: Place }
  | { do: 'remove_item'; item: DraftItem };

const inside = <T>(list: readonly T[], at: number, one: T): T[] => [
  ...list.slice(0, at),
  one,
  ...list.slice(at),
];

export const canAddModule = (draft: Draft): boolean => draft.length < MAX_COURSE_MODULES;
export const isModuleFull = ({ items }: DraftModule): boolean => items.length >= MAX_MODULE_ITEMS;
export const isCourseFull = (draft: Draft): boolean =>
  draft.reduce((count, { items }) => count + items.length, 0) >= MAX_COURSE_ITEMS;

/** Where an item is now, or null when it is in none of the modules. */
export function placeOf(draft: Draft, key: string): Place | null {
  for (const module of draft) {
    const index = module.items.findIndex((item) => item.key === key);
    if (index >= 0) {
      return { moduleKey: module.key, index };
    }
  }
  return null;
}

export const itemAt = (draft: Draft, key: string): DraftItem | undefined =>
  draft.flatMap(({ items }) => items).find((item) => item.key === key);

const changeModule = (
  draft: Draft,
  key: string,
  change: (module: DraftModule) => DraftModule,
): Draft => draft.map((module) => (module.key === key ? change(module) : module));

const withoutItem = (draft: Draft, key: string): Draft =>
  draft.map((module) => ({ ...module, items: module.items.filter((item) => item.key !== key) }));

function moveModule(draft: Draft, key: string, index: number): Draft {
  const module = draft.find((one) => one.key === key);
  return module
    ? inside(
        draft.filter((one) => one !== module),
        index,
        module,
      )
    : draft;
}

/** A module stays when it holds something else than what was there when it was removed. */
function removeModule(draft: Draft, key: string, holding: readonly DraftItem[]): Draft {
  return draft.flatMap((module) => {
    if (module.key !== key) {
      return [module];
    }
    const others = module.items.filter((item) => !holding.some((one) => sameItem(item, one)));
    return others.length > 0 ? [{ ...module, items: others }] : [];
  });
}

/** At the end of its module, which is made again when it is gone. */
function addItem(draft: Draft, home: Home, item: DraftItem): Draft {
  return draft.some(({ key }) => key === home.key)
    ? changeModule(draft, home.key, (module) => ({ ...module, items: [...module.items, item] }))
    : [...draft, { key: home.key, id: null, title: home.title, items: [item] }];
}

/** An item that is gone comes back as a new one. A package cannot: its files went with it. */
function changeItem(draft: Draft, home: Home, item: DraftItem): Draft {
  const now = itemAt(draft, item.key);
  if (!now) {
    return isPackage(item.content)
      ? draft
      : addItem(draft, home, { ...item, id: null, started: false });
  }
  const content = isPackage(now.content) ? now.content : item.content;
  const changed = changedTo(now, { ...item, content });
  return draft.map((module) => ({
    ...module,
    items: module.items.map((one) => (one === now ? changed : one)),
  }));
}

/** A full module takes no more. */
function moveItem(draft: Draft, key: string, { moduleKey, index }: Place): Draft {
  const item = itemAt(draft, key);
  const to = draft.find((module) => module.key === moduleKey);
  if (!item || !to || (!to.items.includes(item) && isModuleFull(to))) {
    return draft;
  }
  return changeModule(withoutItem(draft, key), moduleKey, (module) => ({
    ...module,
    items: inside(module.items, index, item),
  }));
}

export function applyChange(draft: Draft, change: Change): Draft {
  switch (change.do) {
    case 'add_module':
      return [...draft, change.module];
    case 'rename_module':
      return changeModule(draft, change.key, (module) => ({ ...module, title: change.title }));
    case 'move_module':
      return moveModule(draft, change.key, change.index);
    case 'remove_module':
      return removeModule(draft, change.key, change.holding);
    case 'add_item':
      return addItem(draft, change.home, change.item);
    case 'change_item':
      return changeItem(draft, change.home, change.item);
    case 'move_item':
      return moveItem(draft, change.key, change.place);
    case 'remove_item':
      return withoutItem(draft, change.item.key);
  }
}

const isRename = (one: Change | undefined, key: string): boolean =>
  one?.do === 'rename_module' && one.key === key;

/** What was done so far with one more. Typing a name is one change, not one for each letter. */
export function logged(log: readonly Change[], change: Change): readonly Change[] {
  const again = change.do === 'rename_module' && isRename(log.at(-1), change.key);
  return [...(again ? log.slice(0, -1) : log), change];
}
