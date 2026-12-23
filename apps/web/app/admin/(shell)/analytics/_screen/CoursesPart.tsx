'use client';

import { MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import { EmptyState, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { reportPath } from '../../courses/_list/areas';
import { ListSearch } from '../../../_list/ListSearch';
import { usePreviousPage, type ListNavigation } from '../../../_list/navigation';
import { Pager } from '../../../_list/Pager';
import { useCleanAddress, usePaging } from '../../../_list/paging';
import { ProblemCard } from '../../../_list/ProblemCard';
import { Results, SearchOnly } from '../../../_list/styles';
import { ActionLink, VisuallyHidden } from '../../../_ui/parts';
import { analyticsHref, USUAL_PERIOD, type AnalyticsState } from './address';
import * as C from './copy';
import type { CoursesView } from './load';
import { barOf } from './numbers';
import { BarsHead, ProgressBars } from './ProgressBars';
import * as S from './styles';

const TRAIL = 'lms_analytics_trail';

type Rows = Extract<CoursesView, { kind: 'rows' }>;

export interface CoursesPartProps {
  view: CoursesView;
  refusedSearch: boolean;
  nav: ListNavigation<AnalyticsState>;
}

function Nothing({ state }: { state: AnalyticsState }): JSX.Element {
  const past = state.after !== null;
  const searched = state.q === null ? C.EMPTY.none : C.EMPTY.noMatch;
  const { title, body, action } = past ? C.EMPTY.past : searched;
  const href = analyticsHref({ ...state, after: null, q: past ? state.q : null });
  return (
    <EmptyState
      title={title}
      body={body}
      action={action === null ? undefined : <ActionLink href={href}>{action}</ActionLink>}
    />
  );
}

interface PagesProps {
  view: Rows;
  pending: boolean;
  paging: ReturnType<typeof usePaging<AnalyticsState>>;
}

function Pages({ view, pending, paging }: PagesProps): JSX.Element {
  const { state, next, rows } = view;
  const { after } = state;
  // The period does not change which courses are listed, so it is no part of the trail.
  const filters = analyticsHref({ ...state, days: USUAL_PERIOD, after: null });
  const previous = usePreviousPage({ key: TRAIL, filters, after, next });
  return (
    <Pager
      label={C.COURSES.pages}
      countText={C.onPageText(rows.length)}
      onFirstPage={after === null}
      previous={previous}
      next={next}
      pending={pending}
      paging={paging.paging}
      onPage={paging.page}
    />
  );
}

function AddressNotice({ text }: { text: string | false }): JSX.Element | null {
  return text === false ? null : (
    <Notice tone="warning" role="status">
      {text}
    </Notice>
  );
}

// One page of courses is quick to read through; a search only helps once there are more.
const needsSearch = ({ state, next }: Rows): boolean =>
  next !== null || state.after !== null || state.q !== null;

function Listed({ view, refusedSearch, nav }: CoursesPartProps & { view: Rows }): JSX.Element {
  const { state, rows, recovered } = view;
  const { pending } = nav;
  const bars = rows.map(barOf);
  const paging = usePaging(view, nav.go, pending);
  useCleanAddress(recovered || refusedSearch, analyticsHref(state));
  const notice = recovered ? C.COURSES.recovered : refusedSearch && C.COURSES.refusedSearch;
  return (
    <S.CoursesCard>
      <BarsHead title={C.COURSES.title} bars={bars} />
      {needsSearch(view) ? (
        <SearchOnly role="search">
          <ListSearch
            query={state.q}
            onQuery={(q) => paging.change((asked) => ({ ...asked, q, after: null }), 'replace')}
            label={C.COURSES.search}
            placeholder={C.COURSES.searchHint}
            maxLength={MAX_SEARCH_LENGTH}
          />
        </SearchOnly>
      ) : null}
      <AddressNotice text={notice} />
      <Results ref={paging.results} tabIndex={-1} role="region" aria-label={C.COURSES.title}>
        {rows.length > 0 ? (
          <ProgressBars label={C.COURSES.list} bars={bars} hrefOf={reportPath} busy={pending} />
        ) : (
          <Nothing state={state} />
        )}
      </Results>
      {needsSearch(view) && rows.length > 0 ? <Pages {...{ view, pending, paging }} /> : null}
      <VisuallyHidden role="status">
        {pending ? C.COURSES.loading : C.shownText(rows.length)}
      </VisuallyHidden>
    </S.CoursesCard>
  );
}

/** How many finish each course, with the way to its learners, or why that could not be read. */
export function CoursesPart(props: CoursesPartProps): JSX.Element {
  const { view } = props;
  if (view.kind === 'problem') {
    const clearHref = analyticsHref({ ...view.state, q: null, after: null });
    return (
      <div role="alert">
        <ProblemCard problem={view.problem} rows="courses" clearHref={clearHref} />
      </div>
    );
  }
  return <Listed {...props} view={view} />;
}
