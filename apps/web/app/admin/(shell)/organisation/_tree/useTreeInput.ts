'use client';

import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { loadedMore, ROW_COPY } from '../_copy/org-tree';
import { statusKey, type Row } from './rows';
import { commandFor, type TreeCommand } from './tree-keys';
import { groupOf, itemsOf } from './tree-state';
import { useOrgTree } from './TreeProvider';
import { isTyped, matchAfter, TYPE_AHEAD_MS } from './type-ahead';

const wantsBrowser = (event: KeyboardEvent): boolean =>
  event.ctrlKey || event.metaKey || event.altKey;

/** Letters typed close together, as one word. */
function useTyped(): (letter: string) => string {
  const typed = useRef({ text: '', at: 0 });
  return (letter) => {
    const at = Date.now();
    const text = at - typed.current.at > TYPE_AHEAD_MS ? letter : typed.current.text + letter;
    typed.current = { text, at };
    return text;
  };
}

/** Moves keyboard focus to the row that holds the tab stop, when a key or the card asked for it. */
function useRowFocus(box: RefObject<HTMLElement | null>, tabStop: string | null): () => void {
  const { state, now, focusCall, focusGiven } = useOrgTree();
  const wanted = useRef(false);
  useEffect(() => {
    // The tree is drawn afresh after a search, when an old call must not take the focus again.
    wanted.current ||= focusCall !== focusGiven.current;
  }, [focusCall, focusGiven]);
  // After every render: on a phone the tree is still hidden when it is asked, and takes the
  // focus once the way back has shown it.
  useEffect(() => {
    // A key can come before React runs this for what it drew last. The row that was asked for is
    // in the next drawing, and an answer from this one would leave the focus on the row before it.
    if (!wanted.current || tabStop === null || state !== now()) {
      return;
    }
    const drawn = [...(box.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])];
    const row = drawn.find((item) => item.dataset.row === tabStop);
    row?.focus();
    if (row && document.activeElement === row) {
      wanted.current = false;
      focusGiven.current = focusCall;
    }
  });
  return () => {
    wanted.current = true;
  };
}

type FocusOn = (key: string) => void;

/** Loads a group's next page from its own row, and hands the focus on to the first unit it brings. */
function useLoadPage(focusOn: FocusOn): (group: string) => Promise<void> {
  const tree = useOrgTree();
  return async (group) => {
    const before = itemsOf(tree.now(), group).length;
    const loading = tree.load(group);
    // The row that was used is gone, so focus waits on the one that says it is loading.
    focusOn(statusKey(group));
    await loading;
    const items = itemsOf(tree.now(), group);
    const failed = groupOf(tree.now(), group).status === 'failed';
    tree.announce(failed ? ROW_COPY.failed : loadedMore(items.length - before));
    const next = items[before];
    if (next !== undefined && tree.now().focused === statusKey(group)) {
      focusOn(next);
    }
  };
}

function useRun(focusOn: FocusOn): (command: TreeCommand) => void {
  const tree = useOrgTree();
  const loadPage = useLoadPage(focusOn);
  return (command) => {
    switch (command.kind) {
      case 'focus':
        focusOn(command.key);
        break;
      case 'expand':
        tree.dispatch({ type: 'focus', key: command.id });
        tree.open(command.id);
        break;
      case 'collapse':
        tree.dispatch({ type: 'collapse', id: command.id });
        break;
      case 'select':
        tree.dispatch({ type: 'focus', key: command.id });
        tree.select(command.id);
        break;
      default:
        void loadPage(command.group);
    }
  };
}

export interface TreeInput {
  box: RefObject<HTMLDivElement | null>;
  run: (command: TreeCommand) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

/** What clicks and keys on the tree do. */
export function useTreeInput(rows: readonly Row[], tabStop: string | null): TreeInput {
  const tree = useOrgTree();
  const box = useRef<HTMLDivElement>(null);
  const takeFocus = useRowFocus(box, tabStop);
  const type = useTyped();
  const run = useRun((key) => {
    takeFocus();
    tree.dispatch({ type: 'focus', key });
  });
  const typed = (letter: string): TreeCommand | null => {
    const key = matchAfter(rows, tree.now().units, tabStop, type(letter));
    return key === null ? null : { kind: 'focus', key };
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (wantsBrowser(event)) {
      return;
    }
    const { key } = event;
    const command = isTyped(key) ? typed(key) : commandFor(rows, tabStop, key);
    if (command) {
      event.preventDefault();
      run(command);
    }
  };
  return { box, run, onKeyDown };
}
