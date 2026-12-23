'use client';

import { Breadcrumbs, Button, EmptyState, AlertIcon, Notice, PageHeader } from '@open-lms/maker-ui';
import { useRef, type JSX } from 'react';
import type { CourseModules } from '../../../../_api/course-shape';
import { ActionLink, Card, PageStack, ShellLink } from '../../../_ui/parts';
import type { ListProblem } from '../../../_list/problem';
import { coursePath } from '../_course/model';
import { LeaveUnsaved } from '../_leave/LeaveQuestion';
import { CoursesProblem } from '../_list/CoursesProblem';
import { COURSES_PATH } from '../_list/list-state';
import { CONTENT_COPY as C, contentFailure, mergedText } from './content-copy';
import * as S from './content-styles';
import {
  DraftSteps,
  Leave,
  SaveOrNext,
  type ContentCourse,
  type HeaderProps,
} from './ContentSteps';
import { ModulesEditor } from './ModulesEditor';
import { useAlertFocus } from './useAlertFocus';
import { useContent, type ContentState } from './useContent';

export type ContentView =
  { kind: 'modules'; modules: CourseModules } | { kind: 'problem'; problem: ListProblem };

export interface ContentScreenProps {
  course: ContentCourse;
  /** Whose changes these are, so nobody else gets them back in the same tab. */
  owner: string;
  view: ContentView;
}

function Header({ course, at }: HeaderProps): JSX.Element {
  const trail = [
    { label: 'Courses', href: COURSES_PATH },
    { label: course.title, href: coursePath(course.id) },
    { label: C.title },
  ];
  return (
    <PageHeader
      title={
        <S.Title ref={at} tabIndex={-1}>
          {C.title}
        </S.Title>
      }
      description={C.lead}
      breadcrumbs={<Breadcrumbs items={trail} linkComponent={ShellLink} />}
    />
  );
}

type NoticesProps = { isLive: boolean } & Pick<
  ContentState,
  'problem' | 'isRestored' | 'isUncertain' | 'undo'
>;

/** A save that may have been done cannot be undone here: only a next save says how it stands. */
function Restored({ isUncertain, undo }: Pick<NoticesProps, 'isUncertain' | 'undo'>): JSX.Element {
  const again = (
    <Button size="sm" variant="secondary" onClick={undo}>
      {C.undo}
    </Button>
  );
  return (
    <Notice role="status" action={isUncertain ? undefined : again}>
      {isUncertain ? C.restoredSent : C.restored}
    </Notice>
  );
}

/** What came of the last save, and what is good to know before the next. */
function Notices({ isLive, problem, undo, ...kept }: NoticesProps): JSX.Element {
  const alert = useAlertFocus(problem);
  const text = problem?.kind === 'merged' ? mergedText(problem.clashes) : null;
  const refused = problem?.kind === 'refused' ? contentFailure(problem.failure, isLive) : null;
  return (
    <>
      <S.Alert role="alert" ref={alert} tabIndex={-1}>
        {(text ?? refused) ? <Notice tone="warning">{text ?? refused}</Notice> : null}
      </S.Alert>
      {kept.isRestored ? <Restored isUncertain={kept.isUncertain} undo={undo} /> : null}
      {isLive ? <Notice tone="info">{C.live}</Notice> : null}
    </>
  );
}

type EditingProps = Omit<ContentScreenProps, 'view'> & { modules: CourseModules };

function Editing({ course, owner, modules }: EditingProps): JSX.Element {
  const content = useContent({
    courseId: course.id,
    owner,
    modules,
    isLive: course.published,
  });
  const { edit, isDirty, isSaving } = content;
  const title = useRef<HTMLHeadingElement>(null);
  // Focus was on the button, which goes with its notice.
  const undo = () => {
    content.undo();
    title.current?.focus();
  };
  return (
    <S.Page>
      {course.published ? (
        <Header course={course} at={title} />
      ) : (
        <DraftSteps course={course} at={title} go={content.go} />
      )}
      <S.Body>
        <Notices {...content} undo={undo} isLive={course.published} />
        <ModulesEditor
          draft={edit.draft}
          apply={content.apply}
          packages={content.packages}
          busy={isSaving}
        />
      </S.Body>
      <S.Bar>
        <Leave course={course} isDirty={isDirty} />
        <SaveOrNext {...content} course={course} isDirty={isDirty} />
      </S.Bar>
      {isDirty ? <LeaveUnsaved isSaving={isSaving} leave={content.leave} /> : null}
    </S.Page>
  );
}

/** Changes what a saved course is made of. */
export function ContentScreen({ course, owner, view }: ContentScreenProps): JSX.Element {
  if (view.kind === 'modules' && view.modules.canChange) {
    return <Editing course={course} owner={owner} modules={view.modules} />;
  }
  return (
    <PageStack>
      <Header course={course} />
      {view.kind === 'problem' ? (
        <CoursesProblem problem={view.problem} />
      ) : (
        <Card>
          <EmptyState
            icon={<AlertIcon />}
            title={C.fixedTitle}
            body={C.fixedBody}
            action={<ActionLink href={coursePath(course.id)}>{C.back}</ActionLink>}
          />
        </Card>
      )}
    </PageStack>
  );
}
