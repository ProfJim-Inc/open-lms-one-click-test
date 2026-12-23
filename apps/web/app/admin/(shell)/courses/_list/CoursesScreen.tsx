'use client';

import { BookIcon, Button, EmptyState, Notice, PageHeader, PlusIcon } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type JSX, type RefObject } from 'react';
import { ActionLink, Card, PageStack } from '../../../_ui/parts';
import { countText, LIST_COPY, NEW_COURSE } from '../_copy/courses';
import { SectionNav } from '../_sections/SectionNav';
import { AREAS, type Area, type AreaName } from './areas';
import { CourseGrid } from './CourseGrid';
import { CourseSections } from './CourseSections';
import { CourseTable } from './CourseTable';
import { CoursesProblem } from './CoursesProblem';
import { CourseToolbar } from './CourseToolbar';
import { ADD_PATH, clearedHref, filterKey, hasFilters, listHref } from './list-state';
import type { ListView } from './load';
import { useListNavigation } from './navigation';
import { Pager } from './Pager';
import * as S from './styles';

type CoursesView = Extract<ListView, { kind: 'courses' }>;

function Empty({ view, area }: { view: CoursesView; area: Area }): JSX.Element {
  const filtered = hasFilters(view.state);
  const none = area.canAdd ? LIST_COPY.emptyBody : LIST_COPY.emptyReportBody;
  return (
    <Card>
      <EmptyState
        icon={<BookIcon />}
        title={filtered ? LIST_COPY.noMatchTitle : LIST_COPY.emptyTitle}
        body={filtered ? LIST_COPY.noMatchBody : none}
        action={
          filtered ? (
            <ActionLink href={clearedHref(view.state, area.base)}>{LIST_COPY.clear}</ActionLink>
          ) : undefined
        }
      />
    </Card>
  );
}

/** Moves focus to the courses after a page change, so a keyboard user is not left behind. */
function useFocusAfterPaging(after: string | null) {
  const courses = useRef<HTMLElement>(null);
  const paged = useRef(false);
  useEffect(() => {
    if (paged.current) {
      courses.current?.focus();
      paged.current = false;
    }
  }, [after]);
  return { courses, paged };
}

interface CoursesProps {
  view: CoursesView;
  busy: boolean;
  hrefOf: Area['hrefOf'];
  at: RefObject<HTMLElement | null>;
}

function Courses({ view, busy, hrefOf, at }: CoursesProps): JSX.Element {
  const shared = { courses: view.courses, busy, hrefOf };
  return view.state.look === 'list' ? (
    <CourseTable ref={at as RefObject<HTMLDivElement>} {...shared} />
  ) : (
    <CourseGrid ref={at as RefObject<HTMLUListElement>} {...shared} />
  );
}

interface PagesProps {
  view: CoursesView;
  base: string;
  pending: boolean;
  onPage: (after: string | null) => void;
}

function Pages({ view, base, pending, onPage }: PagesProps): JSX.Element {
  return (
    <Pager
      label={LIST_COPY.pages}
      count={view.courses.length === 0 ? '' : countText(view.courses.length)}
      filters={filterKey(view.state, base)}
      after={view.state.after}
      next={view.next}
      pending={pending}
      onPage={onPage}
    />
  );
}

interface CourseListProps {
  view: CoursesView;
  area: Area;
  refusedSearch: boolean;
}

function CourseList({ view, area, refusedSearch }: CourseListProps): JSX.Element {
  const { base, hrefOf } = area;
  const { pending, go } = useListNavigation(view.state, base);
  const { courses, paged } = useFocusAfterPaging(view.state.after);
  useEffect(() => {
    // The address dropped a refused value or a stale page: show the address that was used.
    if (view.recovered || refusedSearch) {
      window.history.replaceState(null, '', listHref(view.state, base));
    }
  }, [view.recovered, refusedSearch, view.state, base]);
  const onPage = (after: string | null) => {
    paged.current = true;
    go((asked) => ({ ...asked, after }), 'push');
  };
  return (
    <S.ListStack>
      <CourseToolbar state={view.state} go={go} categories={view.categories} />
      {view.recovered ? <Notice tone="info">{LIST_COPY.recovered}</Notice> : null}
      {refusedSearch ? <Notice tone="warning">{LIST_COPY.refusedSearch}</Notice> : null}
      {view.sections ? (
        <CourseSections
          sections={view.sections}
          state={view.state}
          base={base}
          busy={pending}
          hrefOf={hrefOf}
        />
      ) : (
        <>
          {view.courses.length === 0 ? (
            <Empty view={view} area={area} />
          ) : (
            <Courses view={view} busy={pending} hrefOf={hrefOf} at={courses} />
          )}
          <Pages view={view} base={base} pending={pending} onPage={onPage} />
        </>
      )}
    </S.ListStack>
  );
}

function NewCourse(): JSX.Element {
  const router = useRouter();
  return (
    <Button startIcon={<PlusIcon />} onClick={() => router.push(ADD_PATH)}>
      {NEW_COURSE}
    </Button>
  );
}

export interface CoursesScreenProps {
  view: ListView;
  area?: AreaName;
  refusedSearch?: boolean;
}

/** The courses page: its heading and the way to add one, then the list or why there is none. */
export function CoursesScreen({
  view,
  area: name = 'library',
  refusedSearch = false,
}: CoursesScreenProps): JSX.Element {
  const area = AREAS[name];
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={name === 'library' ? <SectionNav current="courses" /> : undefined}
        title={area.title}
        description={area.intro}
        actions={area.canAdd ? <NewCourse /> : undefined}
      />
      {view.kind === 'problem' ? (
        <CoursesProblem problem={view.problem} base={area.base} />
      ) : (
        <CourseList view={view} area={area} refusedSearch={refusedSearch} />
      )}
    </PageStack>
  );
}
