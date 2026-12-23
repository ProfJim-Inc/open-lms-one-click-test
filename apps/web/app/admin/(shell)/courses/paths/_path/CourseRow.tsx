'use client';

import type { PathCourse } from '@open-lms/contracts';
import { Lozenge, Menu, type MenuEntry } from '@open-lms/maker-ui';
import type { JSX, PointerEvent } from 'react';
import { ShellLink } from '../../../../_ui/parts';
import { coursePath } from '../../_course/model';
import { CoursePicture } from '../../_cover/CoursePicture';
import { ItemLink, ItemText, Soft } from '../../_outline/outline-styles';
import type { RowDrag } from './drop';
import { actionsFor, PATH_COPY as C } from './path-copy';
import * as S from './styles';

const DOTS = [7, 12, 17].flatMap((y) => [9, 15].map((x) => ({ x, y })));

/** The six dots a row is dragged by. Hidden from screen readers: the menu moves it for them. */
function Grip({ onGrab }: { onGrab: (event: PointerEvent) => void }): JSX.Element {
  return (
    <S.Grip aria-hidden="true" onPointerDown={onGrab}>
      <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" focusable="false">
        {DOTS.map(({ x, y }) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={1.5} />
        ))}
      </svg>
    </S.Grip>
  );
}

export interface CourseRowProps {
  course: PathCourse;
  /** Its number, from 1, and how many there are. */
  place: number;
  count: number;
  drag: RowDrag | null;
  drop: 'before' | 'after' | undefined;
  onGrab: (event: PointerEvent) => void;
  /** To a place counted from 1. */
  onMove: (place: number) => void;
  onRemove: () => void;
}

const entriesOf = ({ place, count, onMove, onRemove }: CourseRowProps): MenuEntry[] => [
  { id: 'up', label: C.up, disabled: place === 1, onSelect: () => onMove(place - 1) },
  { id: 'down', label: C.down, disabled: place === count, onSelect: () => onMove(place + 1) },
  { kind: 'divider', id: 'removing' },
  { id: 'remove', label: C.remove, danger: true, onSelect: onRemove },
];

/** One course of the path, with all that can be done with it in its menu. */
export function CourseRow(props: CourseRowProps): JSX.Element {
  const { course, place, drag, drop, onGrab } = props;
  const lifted = drag?.key === course.id;
  return (
    <S.Row
      data-row={course.id}
      data-lifted={lifted || undefined}
      data-drop={drop}
      style={lifted ? { transform: `translateY(${drag.shift}px)` } : undefined}
    >
      <Grip onGrab={onGrab} />
      <S.Place>{place}</S.Place>
      <S.Picture>
        <CoursePicture course={{ title: course.title, thumbnailUrl: null }} />
      </S.Picture>
      <ItemText>
        <ItemLink as={ShellLink} href={coursePath(course.id)}>
          {course.title}
        </ItemLink>
        {course.published ? null : (
          <Soft>
            <Lozenge tone="warning">{C.draft}</Lozenge> {C.draftHint}
          </Soft>
        )}
      </ItemText>
      <span data-menu={course.id}>
        <Menu label={actionsFor(course.title)} items={entriesOf(props)} />
      </span>
    </S.Row>
  );
}
