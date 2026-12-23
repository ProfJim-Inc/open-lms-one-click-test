'use client';

import type { OrgUnit, OrgUnitList } from '@open-lms/contracts';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type JSX,
  type ReactNode,
  type RefObject,
} from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import type { Answer } from '../_data/answer';
import { askData } from '../_data/client';
import { ORGANISATION_PATH } from '../_actions/rules';
import { rowsOf } from './rows';
import { useTreeStore, type TreeStore } from './useTreeStore';

export interface OrgTree extends TreeStore {
  /** The chosen unit: the one in the address, or the one that is on its way there. */
  selected: string | null;
  /** True until the card of the unit just chosen has arrived. */
  opening: boolean;
  /** From `/me`: only hides the change buttons; the API decides who may change the tree. */
  canManage: boolean;
  /** Shows a unit's card, or none. */
  select: (id: string | null) => void;
  /** Says something to a screen reader, without moving it. */
  announce: (text: string) => void;
  /** Counts up each time keyboard focus should go to the tree's focused row. */
  focusCall: number;
  /** The last such call that was answered. */
  focusGiven: RefObject<number>;
  focusTree: () => void;
}

const TreeContext = createContext<OrgTree | null>(null);

export function useOrgTree(): OrgTree {
  const tree = useContext(TreeContext);
  if (!tree) {
    throw new Error('useOrgTree needs a TreeProvider above it.');
  }
  return tree;
}

/** Brings the chosen unit on screen when a link, a search or Back chose it, not the tree. */
function useShowSelected({ now, reveal }: TreeStore, selected: string | null): void {
  useEffect(() => {
    if (selected === null || rowsOf(now()).some((row) => row.key === selected)) {
      return undefined;
    }
    let current = true;
    void askData<OrgUnit>({ view: 'unit', id: selected }).then((answer) => {
      if (current && answer.ok) {
        void reveal(answer.data);
      }
    });
    return () => {
      current = false;
    };
  }, [selected, now, reveal]);
}

type Choice = Pick<OrgTree, 'selected' | 'opening' | 'select'> & { inAddress: string | null };

/** The chosen unit. It shows as chosen at once, while its card is still on the way. */
function useChoice(): Choice {
  const router = useRouter();
  const inAddress = useSearchParams().get('unit');
  const [asked, setAsked] = useState<string | null>(null);
  const [pending, startOpening] = useTransition();
  const select = useCallback(
    (id: string | null) => {
      const query = id === null ? '' : `?unit=${encodeURIComponent(id)}`;
      setAsked(id);
      startOpening(() => router.push(`${ORGANISATION_PATH}${query}`, { scroll: false }));
    },
    [router],
  );
  const opening = pending && asked !== null && asked !== inAddress;
  return { inAddress, selected: pending ? asked : inAddress, opening, select };
}

interface TreeProviderProps {
  /** The first page of the top of the tree. */
  first: Answer<OrgUnitList>;
  canManage: boolean;
  children: ReactNode;
}

/** Holds the tree for the panel that draws it and the unit card beside it. */
export function TreeProvider({ first, canManage, children }: TreeProviderProps): JSX.Element {
  const store = useTreeStore(first);
  const { inAddress, selected, opening, select } = useChoice();
  const [said, setSaid] = useState({ text: '', count: 0 });
  const [focusCall, setFocusCall] = useState(0);
  const focusGiven = useRef(0);
  useShowSelected(store, inAddress);
  const announce = useCallback(
    (text: string) => setSaid(({ count }) => ({ text, count: count + 1 })),
    [],
  );
  const focusTree = useCallback(() => setFocusCall((count) => count + 1), []);
  const tree = useMemo(
    () => ({
      ...store,
      selected,
      opening,
      canManage,
      select,
      announce,
      focusCall,
      focusGiven,
      focusTree,
    }),
    [store, selected, opening, canManage, select, announce, focusCall, focusTree],
  );
  return (
    <TreeContext value={tree}>
      {children}
      <VisuallyHidden role="status">
        {/* A new element each time, so the same words said twice are read twice. */}
        <span key={said.count}>{said.text}</span>
      </VisuallyHidden>
    </TreeContext>
  );
}
