'use client';

import type { PathCourse } from '@open-lms/contracts';
import { ConfirmDialog, Notice } from '@open-lms/maker-ui';
import { useEffect, useId, useRef, useState, type JSX, type RefObject } from 'react';
import { ChangeMessage, useLast } from '../../_course/section-parts';
import { Soft, Title } from '../../_outline/outline-styles';
import { AddCourses, type AddCoursesProps } from './AddCourses';
import { CourseRow } from './CourseRow';
import { markOf } from './drop';
import {
  addedText,
  movedText,
  PATH_COPY as C,
  REMOVE_BODY,
  removedText,
  removeTitle,
} from './path-copy';
import * as S from './styles';
import { usePathCourses, type PathCoursesState } from './usePathCourses';
import { useRowDrag } from './useRowDrag';

interface Moves {
  /** To a place counted from 1. */
  move: (course: PathCourse, place: number) => void;
  remove: (course: PathCourse) => void;
}

const LIST = 'list';

/** A row that moves keeps the focus on its menu; one that goes leaves it to the list. */
function useMoves(
  { courses, change }: PathCoursesState,
  list: RefObject<HTMLElement | null>,
): Moves {
  const focus = useRef<string | null>(null);
  useEffect(() => {
    const at = focus.current;
    focus.current = null;
    if (at === LIST) {
      list.current?.focus();
    } else if (at !== null) {
      list.current?.querySelector<HTMLElement>(`[data-menu="${at}"] button`)?.focus();
    }
  }, [courses, list]);
  return {
    move: (course, place) => {
      const others = courses.filter(({ id }) => id !== course.id);
      const before = others[place - 1]?.id ?? null;
      focus.current = course.id;
      const done = movedText(course.title, place, courses.length);
      void change({ kind: 'move', courseId: course.id, before }, done);
    },
    remove: (course) => {
      focus.current = LIST;
      void change({ kind: 'remove', courseId: course.id }, removedText(course.title));
    },
  };
}

interface RowsProps extends Moves {
  courses: readonly PathCourse[];
  list: RefObject<HTMLOListElement | null>;
}

function Rows({ courses, list, move, remove }: RowsProps): JSX.Element {
  const keys = courses.map(({ id }) => id);
  const { drag, start } = useRowDrag(list, (landed) => {
    const course = courses.find(({ id }) => id === landed.key);
    if (course && markOf(keys, landed) !== null) {
      move(course, landed.index + 1);
    }
  });
  const mark = markOf(keys, drag);
  return (
    <S.Rows ref={list} tabIndex={-1} aria-label={C.list}>
      {courses.map((course, index) => (
        <CourseRow
          key={course.id}
          course={course}
          place={index + 1}
          count={courses.length}
          drag={drag}
          drop={mark?.key === course.id ? mark.side : undefined}
          onGrab={(event) => start(event, course.id)}
          onMove={(place) => move(course, place)}
          onRemove={() => remove(course)}
        />
      ))}
    </S.Rows>
  );
}

interface RemoveQuestionProps {
  asking: PathCourse | null;
  onClose: () => void;
  onConfirm: (course: PathCourse) => void;
}

function RemoveQuestion({ asking, onClose, onConfirm }: RemoveQuestionProps): JSX.Element {
  return (
    <ConfirmDialog
      open={asking !== null}
      title={removeTitle(useLast(asking?.title))}
      message={REMOVE_BODY}
      confirmLabel={C.removeConfirm}
      tone="danger"
      onClose={onClose}
      onConfirm={() => (asking ? onConfirm(asking) : undefined)}
    />
  );
}

/** What a path with no courses is waiting for, with the first step to take. */
function Nothing({ onAdd }: { onAdd: AddCoursesProps['onAdd'] }): JSX.Element {
  return (
    <S.EmptyCard>
      <S.Steps aria-label={C.steps}>
        <li data-now>
          <S.StepNumber>1</S.StepNumber>
          <S.StepText>
            <span>{C.choose}</span>
            <Soft>{C.addHint}</Soft>
            <AddCourses has={[]} onAdd={onAdd} variant="primary" />
          </S.StepText>
        </li>
        <li>
          <S.StepNumber>2</S.StepNumber>
          <S.StepText>{C.order}</S.StepText>
        </li>
        <li>
          <S.StepNumber>3</S.StepNumber>
          <S.StepText>{C.assign}</S.StepText>
        </li>
      </S.Steps>
    </S.EmptyCard>
  );
}

export interface PathCoursesProps {
  pathId: string;
  courses: readonly PathCourse[];
}

/** The courses of the path in order, with adding, moving and taking out. */
export function PathCourses({ pathId, courses }: PathCoursesProps): JSX.Element {
  const titleId = useId();
  const list = useRef<HTMLOListElement>(null);
  const state = usePathCourses(pathId, courses);
  const { move, remove } = useMoves(state, list);
  const [asking, setAsking] = useState<PathCourse | null>(null);
  const isEmpty = state.courses.length === 0;
  const add = (courseIds: string[]) =>
    state.change({ kind: 'add', courseIds }, addedText(courseIds.length));
  const confirm = (course: PathCourse) => {
    setAsking(null);
    remove(course);
  };
  return (
    <>
      <S.TitleRow>
        <Title id={titleId}>{C.courses}</Title>
        {isEmpty ? null : <AddCourses has={state.courses.map(({ id }) => id)} onAdd={add} />}
      </S.TitleRow>
      <S.CourseList aria-labelledby={titleId}>
        <S.Messages>
          <ChangeMessage message={state.message} />
          {isEmpty || state.courses.some(({ published }) => published) ? null : (
            <Notice>{C.hidden}</Notice>
          )}
        </S.Messages>
        {isEmpty ? (
          <Nothing onAdd={add} />
        ) : (
          <S.ListCard>
            <Rows courses={state.courses} list={list} move={move} remove={setAsking} />
          </S.ListCard>
        )}
      </S.CourseList>
      <RemoveQuestion asking={asking} onClose={() => setAsking(null)} onConfirm={confirm} />
    </>
  );
}
