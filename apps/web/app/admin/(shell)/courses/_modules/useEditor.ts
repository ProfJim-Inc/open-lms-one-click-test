'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { isModuleFull, itemAt, placeOf, type Change, type Place } from './changes';
import {
  emptyModule,
  isPackage,
  nextKey,
  type Draft,
  type DraftItem,
  type DraftModule,
} from './draft';
import { markOf, type Drag } from './drop';
import { LIMIT_COPY, SAID } from './editor-copy';

/** What is being asked, in a dialog over the list. */
export type Asking =
  | { kind: 'add'; moduleKey: string }
  | { kind: 'change' | 'move' | 'remove_item' | 'replace'; key: string }
  | { kind: 'remove_module'; key: string };

const menuOf = (key: string): string => `[data-menu="${key}"] button`;
const fieldOf = (key: string): string => `[data-name="${key}"]`;

/** Puts focus where the last change was made, as what had it may be gone or somewhere else. */
function useFocusAfter(draft: Draft, asking: Asking | null) {
  const list = useRef<HTMLOListElement>(null);
  const wanted = useRef<string | null>(null);
  const isDue = useRef(false);
  const find = () =>
    wanted.current ? (list.current?.querySelector<HTMLElement>(wanted.current) ?? null) : null;
  useEffect(() => {
    if (!isDue.current || asking) {
      return;
    }
    isDue.current = false;
    const target = find();
    target?.focus();
    if (target instanceof HTMLInputElement) {
      target.select();
    }
  }, [draft, asking]);
  // A dialog asks for it as it closes. Null: the button that opened it.
  const back = useMemo(
    () => ({
      get current() {
        return find();
      },
    }),
    [],
  );
  const focusOn = (selector: string | null) => {
    wanted.current = selector;
    isDue.current = selector !== null;
  };
  return { list, back, focusOn };
}

/** Who has the focus once a row is gone: the one after it, else the one before it, else the head. */
function neighbour(rows: readonly { key: string }[], key: string, otherwise: string): string {
  const at = rows.findIndex((row) => row.key === key);
  return (rows[at + 1] ?? rows[at - 1])?.key ?? otherwise;
}

interface Desk {
  draft: Draft;
  apply: (change: Change) => void;
  /** Makes a change, says it, and names what gets the focus. */
  act: (change: Change, message: string, focus: string) => void;
  /** Says what was done outside the draft, and names what gets the focus. */
  tell: (message: string, focus: string) => void;
  ask: (asking: Asking) => void;
  close: () => void;
}

function moduleActions({ draft, apply, act, ask, close }: Desk) {
  const removeModule = ({ key, title, items }: DraftModule) => {
    const next = nextKey(draft);
    const focus = menuOf(neighbour(draft, key, next));
    act({ do: 'remove_module', key, holding: items }, SAID.moduleRemoved(title), focus);
    if (draft.length === 1) {
      // There is always a module to add to.
      apply({ do: 'add_module', module: emptyModule(next) });
    }
    close();
  };
  return {
    addModule: () => {
      const module = emptyModule(nextKey(draft));
      const message = SAID.moduleAdded(draft.length + 1);
      act({ do: 'add_module', module }, message, fieldOf(module.key));
    },
    renameModule: (key: string, title: string) => apply({ do: 'rename_module', key, title }),
    moveModule: ({ key, title }: DraftModule, index: number) => {
      const message = SAID.moduleMoved(title, index + 1, draft.length);
      act({ do: 'move_module', key, index }, message, menuOf(key));
    },
    removeModule,
    /** Asks first when something is in it. */
    startRemoveModule: (module: DraftModule) =>
      module.items.length > 0
        ? ask({ kind: 'remove_module', key: module.key })
        : removeModule(module),
  };
}

function itemActions({ draft, act, tell, ask, close }: Desk) {
  const removeItem = (item: DraftItem) => {
    const home = draft.find(({ key }) => key === placeOf(draft, item.key)?.moduleKey);
    const focus = menuOf(neighbour(home?.items ?? [], item.key, home?.key ?? ''));
    act({ do: 'remove_item', item }, SAID.removed(item.title), focus);
    close();
  };
  return {
    addItem: (item: DraftItem, { key, title }: DraftModule) => {
      const change = { do: 'add_item', home: { key, title }, item } as const;
      act(change, SAID.added(item.title, title), menuOf(item.key));
    },
    /** The module the next item goes to. */
    addInto: (moduleKey: string) => ask({ kind: 'add', moduleKey }),
    /** Its package went in with the upload, so it is in the draft already. */
    uploaded: (item: DraftItem, { title }: DraftModule) =>
      tell(SAID.added(item.title, title), menuOf(item.key)),
    replaced: ({ key, title }: DraftItem) => tell(SAID.changed(title), menuOf(key)),
    changeItem: (item: DraftItem, { key, title }: DraftModule) => {
      const change = { do: 'change_item', home: { key, title }, item } as const;
      act(change, SAID.changed(item.title), menuOf(item.key));
      close();
    },
    moveItem: (item: DraftItem, place: Place) => {
      const to = draft.find(({ key }) => key === place.moduleKey);
      const others = (to?.items ?? []).filter(({ key }) => key !== item.key).length;
      const message = SAID.moved(item.title, place.index + 1, others + 1, to?.title ?? '');
      act({ do: 'move_item', key: item.key, place }, message, menuOf(item.key));
      close();
    },
    removeItem,
    /** Asks first for a package: its file goes with it. */
    startRemoveItem: (item: DraftItem) =>
      isPackage(item.content) ? ask({ kind: 'remove_item', key: item.key }) : removeItem(item),
  };
}

type Actions = ReturnType<typeof moduleActions> & ReturnType<typeof itemActions>;

/** What letting go of something that was dragged does. A full module takes no more. */
function land(draft: Draft, drag: Drag, actions: Actions): string | null {
  if (drag.of === 'module') {
    const module = draft.find(({ key }) => key === drag.key);
    if (module) {
      actions.moveModule(module, drag.index);
    }
    return null;
  }
  const item = itemAt(draft, drag.key);
  const to = draft.find(({ key }) => key === drag.place.moduleKey);
  if (!item || !to) {
    return null;
  }
  if (!to.items.includes(item) && isModuleFull(to)) {
    return LIMIT_COPY.module;
  }
  actions.moveItem(item, drag.place);
  return null;
}

export type Editor = ReturnType<typeof useEditor>;

/** Everything that can be done to the modules, with what is said and where focus goes after each. */
export function useEditor(draft: Draft, apply: (change: Change) => void) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const [said, setSaid] = useState('');
  const { list, back, focusOn } = useFocusAfter(draft, asking);
  const ask = (next: Asking) => {
    focusOn(null);
    setAsking(next);
  };
  const tell: Desk['tell'] = (message, focus) => {
    setSaid(message);
    focusOn(focus);
  };
  const act: Desk['act'] = (change, message, focus) => {
    apply(change);
    tell(message, focus);
  };
  const desk: Desk = { draft, apply, act, tell, ask, close: () => setAsking(null) };
  const actions = { ...moduleActions(desk), ...itemActions(desk) };
  const drop = (drag: Drag) => {
    // Let go where it was: nothing changes, so there is nothing to say either.
    const refused = markOf(draft, drag) ? land(draft, drag, actions) : null;
    if (refused) {
      setSaid(refused);
    }
  };
  return { list, back, said, asking, ask, close: desk.close, drop, ...actions };
}
