import type { JSX } from 'react';
import type { CourseRow } from '../../_courses/course-row';
import { LocalDate } from '../../_courses/LocalDate';
import type { PathDue } from '../../_courses/path-groups';
import { longDay } from '../../_learning/model';

function State({ row }: { row: CourseRow }): JSX.Element {
  if (row.state === 'completed') {
    return <>Completed {row.completedAt === null ? null : <LocalDate iso={row.completedAt} />}</>;
  }
  return <>{row.state === 'in_progress' ? `In progress · ${row.percent}%` : 'Not started'}</>;
}

/** The day something has to be done, and that the day has passed: the server says so. */
export function Due({ due: { at, overdue } }: { due: PathDue }): JSX.Element {
  return (
    <>
      <span>Due {longDay(at)}</span>
      {overdue ? <strong>Overdue</strong> : null}
    </>
  );
}

/** What a course is, how far the learner is, and when it is due: every word is the server's. */
export function CourseStatus({ row, due }: { row: CourseRow; due?: PathDue }): JSX.Element {
  const facts = [row.kind, row.duration].filter(Boolean).join(' · ');
  return (
    <>
      {facts === '' ? null : <span>{facts}</span>}
      <span>
        <State row={row} />
      </span>
      {due === undefined || row.state === 'completed' ? null : <Due due={due} />}
      {row.href === null ? <span>No longer available</span> : null}
    </>
  );
}
