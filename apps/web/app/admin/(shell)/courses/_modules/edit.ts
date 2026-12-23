import type { CourseModules } from '../../../../_api/course-shape';
import { applyChange, logged, type Change } from './changes';
import { asCopied } from './copied';
import { draftOf, FIRST_DRAFT, isWhatWasSent, sameDraft, type Draft } from './draft';
import { clashesOf, idsOfArrived, NO_CLASHES, redo, type Clashes } from './merge';

/** A save that was never answered: it may have arrived, or still be on its way. */
export interface Sent {
  draft: Draft;
  /** What was done after it. */
  since: readonly Change[];
}

/** The modules of a course while someone changes them. */
export interface Edit {
  /** As they were saved when the changing started. */
  base: Draft;
  /** The version of `base`, which a save sends back. */
  revision: number;
  /** As they are on the page. */
  draft: Draft;
  /** What was done to get from one to the other. */
  log: readonly Change[];
  /** The oldest first. */
  sent: readonly Sent[];
}

const startingFrom = (base: Draft, revision: number): Edit => ({
  base,
  revision,
  draft: base,
  log: [],
  sent: [],
});

/** A course that is still to be made. */
export const NEW_EDIT: Edit = startingFrom(FIRST_DRAFT, 0);

export const editOf = (stored: CourseModules): Edit =>
  startingFrom(draftOf(stored), stored.revision);

export const isChanged = ({ draft, base }: Edit): boolean => !sameDraft(draft, base);

/** Whether all of it is stored, the module an empty course starts with included. */
export const isStored = (edit: Edit): boolean =>
  !isChanged(edit) && edit.sent.length === 0 && edit.draft.every(({ id }) => id !== null);

export const withChange = (edit: Edit, change: Change): Edit => ({
  ...edit,
  draft: applyChange(edit.draft, change),
  log: logged(edit.log, change),
  sent: edit.sent.map(({ draft, since }) => ({ draft, since: logged(since, change) })),
});

/** Marked before it is sent, as no answer may ever come. */
export const asSent = (edit: Edit): Edit =>
  edit.sent.at(-1)?.since.length === 0
    ? edit
    : { ...edit, sent: [...edit.sent, { draft: edit.draft, since: [] }] };

/** The same modules for another course, when the one they were for is gone. */
export function asNew({ draft }: Edit): Edit {
  let count = 0;
  const fresh = () => {
    count += 1;
    return { key: `new-${count}`, id: null };
  };
  const again = draft.map((module) => ({
    ...module,
    ...fresh(),
    items: module.items.map((item) => ({ ...item, ...fresh(), started: false })),
  }));
  const log = again.flatMap(({ items, ...module }): Change[] => [
    { do: 'add_module', module: { ...module, items: [] } },
    ...items.map((item): Change => ({ do: 'add_item', home: module, item })),
  ]);
  return { ...NEW_EDIT, draft: again, log };
}

/** Puts the ids that a save gave out where the made-up keys are. */
function withIds<T>(value: T, ids: ReadonlyMap<unknown, string>): T {
  const given = new Set(ids.values());
  const put = (name: string, one: unknown): unknown => {
    if (name === 'key' || name === 'moduleKey') {
      return ids.get(one) ?? one;
    }
    const row = one as { key?: string; id?: string | null } | null;
    const isSaved = typeof row?.key === 'string' && row.id === null && given.has(row.key);
    return isSaved ? { ...row, id: row.key } : one;
  };
  return JSON.parse(JSON.stringify(value), put) as T;
}

/** What is stored is what was sent: it was saved after all. */
function carriedOn(edit: Edit, { draft: sent, since }: Sent, base: Draft, revision: number): Edit {
  const ids = new Map(
    sent.flatMap((module, index) => {
      const stored = base[index];
      const items = module.items.map(
        ({ key }, at) => [key, stored?.items[at]?.key ?? key] as const,
      );
      return [[module.key, stored?.key ?? module.key] as const, ...items];
    }),
  );
  const { draft, log } = withIds({ draft: edit.draft, log: since }, ids);
  return { base, revision, draft, log, sent: [] };
}

export interface Reconciled {
  edit: Edit;
  /** Someone else's changes came in, so the person looks before anything is saved over them. */
  isMerged: boolean;
  /** The names of what both sides changed. */
  clashes: Clashes;
}

/** Brings the changes over to what is stored now. */
export function reconcile(before: Edit, saved: CourseModules): Reconciled {
  const { revision } = saved;
  if (revision === before.revision) {
    // What was sent can still arrive for as long as nothing else was saved.
    return { edit: before, isMerged: false, clashes: NO_CLASHES };
  }
  const stored = draftOf(saved);
  const edit = asCopied(before, stored);
  const arrived = edit.sent.findLast(({ draft }) => isWhatWasSent(stored, draft));
  if (arrived) {
    return {
      edit: carriedOn(edit, arrived, stored, revision),
      isMerged: false,
      clashes: NO_CLASHES,
    };
  }
  const sides = { base: edit.base, stored };
  const ids = idsOfArrived(
    edit.sent.map(({ draft }) => draft),
    sides,
  );
  const mine = withIds({ draft: edit.draft, log: edit.log }, ids);
  const { draft, log } = redo(sides, mine.log);
  // After a save without an answer, what looks untouched may have been put back by someone.
  const isUntouched = edit.sent.length === 0 && sameDraft(stored, edit.base);
  const isTheirsSeen = isUntouched || sameDraft(stored, draft);
  return {
    edit: { base: stored, revision, draft, log, sent: [] },
    isMerged: !isTheirsSeen || !sameDraft(draft, mine.draft),
    clashes: clashesOf(sides, mine.draft, draft),
  };
}
