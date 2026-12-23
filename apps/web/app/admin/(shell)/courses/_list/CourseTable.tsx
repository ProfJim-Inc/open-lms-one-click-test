'use client';

import { Lozenge, RowList, Table, type TableColumn } from '@open-lms/maker-ui';
import type { JSX, Ref } from 'react';
import { ShellLink } from '../../../_ui/parts';
import type { CourseCard } from '../_course/model';
import { LIST_COPY, metaText, STATE_COPY, typeLabel } from '../_copy/courses';
import { hiddenText } from '../_copy/hidden';
import { CoursePicture } from '../_cover/CoursePicture';
import * as S from './styles';

export interface CourseTableProps {
  courses: readonly CourseCard[];
  busy: boolean;
  hrefOf: (course: CourseCard) => string;
  ref?: Ref<HTMLDivElement>;
}

const columnsFor = (hrefOf: CourseTableProps['hrefOf']): TableColumn<CourseCard>[] => [
  {
    key: 'title',
    header: 'Course',
    pinned: true,
    cell: (course) => (
      <S.RowLink href={hrefOf(course)}>
        <CoursePicture course={course} />
        <span>{course.title}</span>
      </S.RowLink>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (course) => (
      <S.Status>
        <Lozenge tone={STATE_COPY[course.state].tone} dot>
          {STATE_COPY[course.state].label}
        </Lozenge>
        <S.Count>{hiddenText(course)}</S.Count>
      </S.Status>
    ),
  },
];

const LIBRARY_COLUMNS: readonly TableColumn<CourseCard>[] = [
  { key: 'type', header: 'Type', cell: typeLabel },
  { key: 'changed', header: 'Changed', cell: (course) => course.changed },
];

/** The same courses as rows: a table where there is room, a list on a phone. */
export function CourseTable({ courses, busy, hrefOf, ref }: CourseTableProps): JSX.Element {
  // Someone who only reads progress is told neither of these by the API.
  const known = courses.some((course) => course.changed !== null) ? LIBRARY_COLUMNS : [];
  return (
    <S.TableBox ref={ref} tabIndex={-1}>
      <S.WideRows>
        <Table
          caption={LIST_COPY.grid}
          columns={[...columnsFor(hrefOf), ...known]}
          rows={courses}
          getRowId={(course) => course.id}
          busy={busy}
        />
      </S.WideRows>
      <S.NarrowRows aria-busy={busy || undefined}>
        <RowList
          aria-label={LIST_COPY.grid}
          linkComponent={ShellLink}
          items={courses.map((course) => ({
            key: course.id,
            title: course.title,
            caption: metaText(course),
            href: hrefOf(course),
          }))}
        />
      </S.NarrowRows>
    </S.TableBox>
  );
}
