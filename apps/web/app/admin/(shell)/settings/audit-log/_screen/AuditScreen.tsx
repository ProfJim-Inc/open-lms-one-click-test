'use client';

import { Button, EmptyState, Notice, PageHeader, SearchIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { Pager } from '../../../../_list/Pager';
import { useCleanAddress } from '../../../../_list/paging';
import { ListStack } from '../../../../_list/styles';
import { ActionLink, Card, PageStack, VisuallyHidden } from '../../../../_ui/parts';
import { SettingsTabs } from '../../../../_ui/settings';
import * as C from '../_copy/screen';
import { AUDIT_PATH, auditHref, hasFilters, type AuditState } from '../_state/address';
import { isWithinWeek, lastWeek } from '../_state/dates';
import type { AuditView } from '../_state/load';
import { Filters } from './Filters';
import { Problem } from './Problem';
import { RecordList } from './RecordList';
import * as S from './styles';
import { useAuditNavigation, type AuditNavigation } from './useAuditNavigation';
import { useCsvExport } from './useCsvExport';

type RecordsView = Extract<AuditView, { kind: 'records' }>;

interface NothingProps {
  state: AuditState;
  /** A link here goes away with its answer. */
  onLeave: () => void;
}

function Nothing({ state, onLeave }: NothingProps): JSX.Element {
  if (state.after !== null) {
    const first = auditHref({ ...state, after: null });
    return (
      <EmptyState
        {...C.EMPTY.past}
        action={
          <ActionLink href={first} onClick={onLeave}>
            {C.FIRST_PAGE}
          </ActionLink>
        }
      />
    );
  }
  return hasFilters(state) ? (
    <EmptyState
      icon={<SearchIcon />}
      {...C.EMPTY.filtered}
      action={
        <ActionLink href={AUDIT_PATH} onClick={onLeave}>
          {C.CLEAR}
        </ActionLink>
      }
    />
  ) : (
    <EmptyState {...C.EMPTY.none} />
  );
}

function Shown({ view, nav }: { view: RecordsView; nav: AuditNavigation }): JSX.Element {
  const { records, units, recovered, state, next } = view;
  const { pending, paging, previous } = nav;
  useCleanAddress(recovered, auditHref(state));
  return (
    <>
      {recovered ? (
        <Notice tone="warning" role="status">
          {C.RECOVERED}
        </Notice>
      ) : null}
      <S.Results ref={paging.results} tabIndex={-1} role="region" aria-label={C.CAPTION}>
        {records.length > 0 ? (
          <RecordList records={records} units={units} busy={pending} />
        ) : (
          <Card>
            <Nothing state={state} onLeave={nav.focusNext} />
          </Card>
        )}
      </S.Results>
      {records.length > 0 ? (
        <Pager
          label={C.PAGES}
          countText={C.countText(records.length)}
          onFirstPage={state.after === null}
          previous={previous}
          next={next}
          pending={pending}
          paging={paging.paging}
          onPage={paging.page}
        />
      ) : null}
      <VisuallyHidden role="status">
        {pending ? C.LOADING : C.shownText(records.length)}
      </VisuallyHidden>
    </>
  );
}

/** The top of the page, with the way to save what the filters leave. */
function Head({ view }: { view: AuditView }): JSX.Element {
  const { busy, problem, run } = useCsvExport(view.state);
  const nothing = view.kind === 'problem' || view.records.length === 0;
  return (
    <>
      <PageHeader
        breadcrumbs={<SettingsTabs current="audit" />}
        title={
          <>
            {C.TITLE} <S.Stress>{C.TITLE_STRESS}</S.Stress>
          </>
        }
        description={C.INTRO}
        actions={
          <Button onClick={run} loading={busy} disabled={nothing}>
            {C.EXPORT}
          </Button>
        }
      />
      {problem ? (
        <Notice tone="warning" role="alert">
          {C.EXPORT_PROBLEMS[problem]}
        </Notice>
      ) : null}
    </>
  );
}

/** The audit log: what to look for, then who changed what, newest first. */
export function AuditScreen({ view }: { view: AuditView }): JSX.Element {
  const nav = useAuditNavigation(view);
  const showLastWeek = (): void => {
    nav.focusNext();
    nav.filter(lastWeek());
  };
  return (
    <PageStack>
      <Head view={view} />
      <ListStack>
        <Filters
          state={view.state}
          names={view.names}
          onChange={nav.filter}
          onClear={nav.focusNext}
        />
        {view.kind === 'problem' ? (
          <Problem
            problem={view.problem}
            onLastWeek={showLastWeek}
            short={isWithinWeek(view.state)}
          />
        ) : (
          <Shown view={view} nav={nav} />
        )}
      </ListStack>
    </PageStack>
  );
}
