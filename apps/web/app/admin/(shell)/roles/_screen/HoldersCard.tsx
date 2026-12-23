'use client';

import { ROLES, type Role } from '@open-lms/contracts';
import { Notice, SectionCard, SegmentedTabs } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type JSX } from 'react';
import { useListNavigation, usePreviousPage } from '../../../_list/navigation';
import { Pager, type PagerProps } from '../../../_list/Pager';
import { useCleanAddress, usePaging } from '../../../_list/paging';
import { TouchSized } from '../../../_list/TouchSized';
import { Results } from '../../../_list/styles';
import type { Viewer } from '../../people/_person/rules';
import { ProblemCard } from '../../people/_list/ListProblem';
import * as C from '../_copy/screen';
import { giveBlocked } from '../_rules/holders';
import { rolesHref, type RolesState } from '../_state/address';
import type { HoldersView, RoleCount } from '../_state/load';
import { GiveRole, type Say } from './GiveRole';
import { HolderRow } from './HolderRow';
import { Said } from './Said';
import * as S from './styles';

const TRAIL_KEY = 'lms_role_holders_trail';
const PANEL_ID = 'role-holders';
const tabId = (role: Role): string => `role-tab-${role}`;

/** Says what a change did, here rather than on its row, which may have left the page. */
function useAnnouncement(): {
  said: string | null;
  leftToDo: boolean;
  /** How many changes were said, since two can be said in the same words. */
  changes: number;
  say: Say;
} {
  const router = useRouter();
  const [said, setSaid] = useState<string | null>(null);
  const [leftToDo, setLeftToDo] = useState(false);
  const [changes, setChanges] = useState(0);
  const say: Say = (message, left = false) => {
    setSaid(message);
    setLeftToDo(left);
    setChanges((count) => count + 1);
    router.refresh();
  };
  return { said, leftToDo, changes, say };
}

interface ListProps {
  state: RolesState;
  view: Extract<HoldersView, { kind: 'people' }>;
  viewer: Viewer;
  onDone: (message: string) => void;
}

function HolderList({ state, view, viewer, onDone }: ListProps): JSX.Element {
  if (view.people.length === 0) {
    return <S.Small>{state.after === null ? C.noHolders(state.role) : C.PAST_END}</S.Small>;
  }
  return (
    <S.HolderList aria-label={C.holdersCaption(state.role)}>
      {view.people.map((person) => (
        <HolderRow
          key={person.id}
          person={person}
          role={state.role}
          viewer={viewer}
          onDone={onDone}
        />
      ))}
    </S.HolderList>
  );
}

/** The way to the other pages, at a thumb's size where the page is as narrow as a phone. */
function HolderPages(props: Omit<PagerProps, 'label' | 'touch'>): JSX.Element {
  return (
    <TouchSized>{(touch) => <Pager {...props} label={C.HOLDER_PAGES} touch={touch} />}</TouchSized>
  );
}

/** One page of holders and the way to the others. */
function Holders(props: ListProps): JSX.Element {
  const { state, view } = props;
  const { pending, go } = useListNavigation(state, rolesHref);
  const { results, paging, page } = usePaging(view, go, pending);
  const previous = usePreviousPage({
    key: TRAIL_KEY,
    filters: rolesHref({ role: state.role, after: null, unit: null }),
    after: state.after,
    next: view.next,
  });
  useCleanAddress(view.recovered, rolesHref(state));
  return (
    <>
      {view.recovered ? (
        <Notice tone="warning" role="status">
          {C.RECOVERED}
        </Notice>
      ) : null}
      <Results ref={results} tabIndex={-1} role="region" aria-label={C.HOLDERS_REGION}>
        <HolderList {...props} />
      </Results>
      {state.after === null && view.next === null ? null : (
        <HolderPages
          countText={C.pageCount(view.people.length)}
          onFirstPage={state.after === null}
          previous={previous}
          next={view.next}
          pending={pending}
          paging={paging}
          onPage={page}
        />
      )}
    </>
  );
}

export interface HoldersCardProps {
  state: RolesState;
  counts: readonly RoleCount[];
  view: HoldersView;
  viewer: Viewer;
}

/** One role's holders and Give. Drawn afresh for each role, so nothing said carries over. */
function RolePanel({ state, view, viewer }: Omit<HoldersCardProps, 'counts'>): JSX.Element {
  const { said, leftToDo, changes, say } = useAnnouncement();
  const block = giveBlocked(viewer, state.role);
  return (
    <S.Stack id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(state.role)}>
      <Said text={said} leftToDo={leftToDo} />
      {block === null ? (
        <GiveRole role={state.role} viewer={viewer} changes={changes} onDone={say} />
      ) : (
        <S.Small>{C.BLOCK_COPY[block]}</S.Small>
      )}
      {view.kind === 'problem' ? (
        <ProblemCard problem={view.problem} />
      ) : (
        <Holders state={state} view={view} viewer={viewer} onDone={say} />
      )}
    </S.Stack>
  );
}

const tabsOf = (counts: readonly RoleCount[]) =>
  ROLES.map((role) => ({
    value: role,
    id: tabId(role),
    controls: PANEL_ID,
    label: C.tabLabel(role),
    count: C.tabCount(counts.find((entry) => entry.role === role)),
  }));

/** A tab per role; under it, the people who hold it across the organisation, and Give. */
export function HoldersCard({ counts, ...panel }: HoldersCardProps): JSX.Element {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const { state } = panel;
  const choose = (value: string): void => {
    const role = ROLES.find((name) => name === value) ?? state.role;
    startTransition(() =>
      router.push(rolesHref({ ...state, role, after: null }), { scroll: false }),
    );
  };
  return (
    <SectionCard title={C.HOLDERS_TITLE} description={C.HOLDERS_DESCRIPTION}>
      <S.Stack>
        <SegmentedTabs
          aria-label={C.HOLDERS_TITLE}
          items={tabsOf(counts)}
          value={state.role}
          activation="manual"
          onChange={choose}
        />
        <RolePanel key={state.role} {...panel} />
      </S.Stack>
    </SectionCard>
  );
}
