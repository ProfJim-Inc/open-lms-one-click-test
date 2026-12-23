import * as schema from '../../schema.js';
import { placedColumns, type CourseKindName, type PlacedContent } from '../content-values.js';

export type CourseModuleRow = typeof schema.courseModules.$inferSelect;
export type CourseItemRow = typeof schema.courseItems.$inferSelect;
export type CourseItemKindName = CourseItemRow['kind'];

/** What an item plays. An LTI tool and an uploaded video are still for whole courses only. */
export type ItemContentValues = Omit<PlacedContent, 'kind' | 'ltiToolId'> & {
  kind: CourseItemKindName;
};

export function itemColumns({ kind, ...content }: ItemContentValues) {
  const { ltiToolId: _tool, videoId: _file, ...columns } = placedColumns({ kind, ...content });
  return { ...columns, kind };
}

interface Playing {
  kind: CourseKindName;
  contentUrl: string | null;
}

/** Whether what a course plays can be an item as it is: every other column is one items have too. */
export function canBeItem<T extends Playing>(
  content: T,
): content is T & { kind: CourseItemKindName } {
  const { kind, contentUrl } = content;
  const known = (schema.ITEM_KINDS as readonly CourseKindName[]).includes(kind);
  return known && (contentUrl !== null || kind === 'scorm' || kind === 'cmi5');
}

/**
 * The kinds a learner can open as an item. A coach or roleplay opens only as a whole course yet,
 * so with one as an item nobody could finish the course.
 */
export const OPENED_ITEM_KINDS = ['link', 'video', 'scorm', 'cmi5'] as const;

const canBeOpened = ({ kind }: { kind: CourseKindName }): boolean =>
  (OPENED_ITEM_KINDS as readonly CourseKindName[]).includes(kind);

/** Whether a course that was never divided can become one with what it plays as its first item. */
export const canBeFirstItem = (content: Playing): boolean =>
  canBeItem(content) && canBeOpened(content);

/** An item as an author knows it. */
export interface NamedItem {
  id?: string;
  title: string;
}

/** The first item that nobody could open. */
export function closedItem(
  modules: readonly { items: readonly (NamedItem & { kind: CourseKindName })[] }[],
): NamedItem | undefined {
  const closed = modules.flatMap(({ items }) => items).find((item) => !canBeOpened(item));
  return closed && { id: closed.id, title: closed.title };
}

/** What an author sets on an item. */
export interface ItemValues {
  kind: CourseItemKindName;
  title: string;
  description: string | null;
  /** Null for an uploaded package. */
  contentUrl: string | null;
  completionRule: CourseItemRow['completionRule'];
  completionPercent: number | null;
  /** Null for a video whose length is not known yet: its course cannot be published. */
  durationSeconds: number | null;
  /** Only a coach or roleplay has one: the id its own server knows it by. */
  launchTargetId: string | null;
}

export interface StoredItem extends ItemValues {
  id: string;
}

/** A module as it is kept, with its items in order. */
export interface StoredModule {
  id: string;
  title: string;
  items: StoredItem[];
}

/** An item as an author sends it: with its id to keep it, without one to add it. */
export interface IncomingItem extends ItemValues {
  id?: string;
  /** Set on a new one that was copied from the library. */
  libraryItemId?: string;
}

export interface IncomingModule {
  id?: string;
  title: string;
  items: IncomingItem[];
}

interface Holding {
  items: readonly { kind: CourseKindName; durationSeconds: number | null }[];
}

/** Whether learners could be given these modules: something to open, and every video's length. */
export function canBePublished(modules: readonly Holding[]): boolean {
  const items = modules.flatMap((module) => module.items);
  return (
    items.length > 0 &&
    items.every((item) => item.kind !== 'video' || item.durationSeconds !== null)
  );
}
