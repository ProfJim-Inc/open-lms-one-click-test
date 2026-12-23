import type { ItemContentInput, SavedItem, SavedModule } from '@open-lms/contracts';
import type { CourseModules, ShownContent } from '../../../../_api/course-shape';

/** An item while the course is being put together. */
export interface DraftItem {
  /** Tells it apart on the page: its id, or a made-up one until it is saved. */
  key: string;
  /** Null until it is saved. */
  id: string | null;
  title: string;
  description: string | null;
  content: ShownContent;
  /** Someone has opened it, so its type stays as it is. */
  started: boolean;
  /** Set while it is new and as it was picked from the library: a save has it copied from there. */
  libraryItemId?: string;
}

export interface DraftModule {
  key: string;
  id: string | null;
  title: string;
  items: readonly DraftItem[];
}

export type Draft = readonly DraftModule[];

/** What a module is called until it gets a name. */
export const UNTITLED = 'Untitled';

const NEW = /^new-(\d+)$/;

/**
 * A key nothing had before, what was removed meanwhile included: a save that was not answered may
 * still know that one.
 */
export function nextKey(draft: Draft): string {
  const keys = draft.flatMap(({ key, items }) => [key, ...items.map((item) => item.key)]);
  const used = keys.map((key) => Number(NEW.exec(key)?.[1] ?? 0));
  return `new-${Math.max(Date.now(), ...used.map((last) => last + 1))}`;
}

export const emptyModule = (key: string): DraftModule => ({
  key,
  id: null,
  title: UNTITLED,
  items: [],
});

/** What every new course starts with. */
export const FIRST_DRAFT: Draft = [emptyModule('new-1')];

export const isPackage = ({ kind }: ShownContent): boolean => kind === 'scorm' || kind === 'cmi5';

/** The saved modules, to change them. A course with nothing in it starts with an empty one. */
export function draftOf({ modules }: Pick<CourseModules, 'modules'>): Draft {
  if (modules.length === 0) {
    return FIRST_DRAFT;
  }
  return modules.map(({ id, title, items }) => ({
    key: id,
    id,
    title: title ?? UNTITLED,
    items: items.map((item) => ({ key: item.id, ...item })),
  }));
}

const textOf = (content: ShownContent): string =>
  JSON.stringify(Object.entries(content).sort(([a], [b]) => a.localeCompare(b)));

export const sameContent = (one: ShownContent, other: ShownContent): boolean =>
  textOf(one) === textOf(other);

/** Text as it is stored: a paste can bring line breaks and tabs, which are refused. */
export const oneLine = (text: string): string =>
  text
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\p{Cc}+/gu, ' ')
    .trim();

/** A module's name as it is sent. One left empty is still untitled. */
export const nameOf = ({ title }: Pick<DraftModule, 'title'>): string => oneLine(title) || UNTITLED;

export const saysTheSame = (one: DraftItem, other: DraftItem | undefined): boolean =>
  one.title === other?.title &&
  one.description === other.description &&
  sameContent(one.content, other.content);

export const sameItem = (one: DraftItem, other: DraftItem | undefined): boolean =>
  one.key === other?.key && saysTheSame(one, other);

const sameModule = (one: DraftModule, other: DraftModule | undefined): boolean =>
  one.key === other?.key &&
  one.title === other.title &&
  one.items.length === other.items.length &&
  one.items.every((item, index) => sameItem(item, other.items[index]));

/** Whether nothing was changed. */
export const sameDraft = (one: Draft, other: Draft): boolean =>
  one.length === other.length && one.every((module, index) => sameModule(module, other[index]));

/**
 * Whether what is stored is what was sent, so that a save whose answer was lost is not done twice.
 * What was new when it was sent has an id only on one side.
 */
export const isWhatWasSent = (stored: Draft, sent: Draft): boolean =>
  stored.length === sent.length &&
  sent.every((module, index) => {
    const other = stored[index];
    return (
      other?.title === nameOf(module) &&
      other.items.length === module.items.length &&
      module.items.every((item, at) => saysTheSame(item, other.items[at]))
    );
  });

const itemsById = (draft: Draft): ReadonlyMap<string, DraftItem> =>
  new Map(
    draft.flatMap(({ items }) => items.flatMap((item) => (item.id ? [[item.id, item]] : []))),
  );

/** The item as someone changed it. With other content it is no longer the one from the library. */
export function changedTo(
  was: DraftItem,
  now: Pick<DraftItem, 'title' | 'description' | 'content'>,
): DraftItem {
  const { libraryItemId, ...item } = was;
  const isCopy = libraryItemId !== undefined && sameContent(was.content, now.content);
  const { title, description, content } = now;
  return { ...item, title, description, content, ...(isCopy ? { libraryItemId } : {}) };
}

/** What an item opens as it is sent. Nothing for what comes from an upload: it changes by one. */
function sentContent(content: ShownContent): ItemContentInput | undefined {
  if (content.kind === 'link') {
    return content;
  }
  if (content.kind !== 'video' || content.url === null) {
    return undefined;
  }
  const { file: _file, url, ...video } = content;
  return { ...video, url };
}

/** An item as it is sent. What it opens is left out when it did not change, or was uploaded. */
function savedItem(item: DraftItem, was: DraftItem | undefined): SavedItem {
  const content = sentContent(item.content);
  const saved = {
    ...(item.id === null ? {} : { id: item.id }),
    title: item.title,
    description: item.description,
  };
  if (item.id === null && item.libraryItemId) {
    return { ...saved, libraryItemId: item.libraryItemId };
  }
  const isSame = was !== undefined && sameContent(was.content, item.content);
  return content === undefined || isSame ? saved : { ...saved, content };
}

/** The draft as the API takes it. `was` is what the course had when the draft was started. */
export function savedOf(draft: Draft, was: Draft): SavedModule[] {
  const before = itemsById(was);
  return draft.map((module) => ({
    ...(module.id === null ? {} : { id: module.id }),
    title: nameOf(module),
    items: module.items.map((item) => savedItem(item, before.get(item.id ?? ''))),
  }));
}
