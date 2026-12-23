import type { JSX } from 'react';
import { ShellLink } from '../../../admin/_ui/parts';
import type { CourseRow } from '../../_courses/course-row';
import type { PathDue } from '../../_courses/path-groups';
import { MY_COURSES_TITLE } from '../../_ui/routes';
import { CourseStatus } from './course-status';
import styles from './courses.module.css';
import { Cover } from './Cover';
import ui from './ui.module.css';

interface RowProps {
  row: CourseRow;
  due?: PathDue;
  onMakeActive: () => void;
}

function Summary({ row, due }: Omit<RowProps, 'onMakeActive'>): JSX.Element {
  return (
    <>
      <Cover id={row.key} />
      <span className={ui.text}>
        <b>{row.title}</b>
        <span className={styles.status}>
          <CourseStatus row={row} due={due} />
        </span>
      </span>
    </>
  );
}

export function MakeActive({ row, onMakeActive }: Omit<RowProps, 'due'>): JSX.Element | null {
  return row.state === 'completed' ? null : (
    <button
      type="button"
      className={`${ui.button} ${styles.pick}`}
      aria-label={`Make active: ${row.title}`}
      onClick={onMakeActive}
    >
      Make active
    </button>
  );
}

/** A course that was taken offline stays listed, because it was completed, but it does not open. */
function Row(props: RowProps): JSX.Element {
  const { row, due, onMakeActive } = props;
  return (
    <li className={`${ui.row} ${styles.row}`} data-course={row.key}>
      {row.href === null ? (
        <span className={styles.open}>
          <Summary row={row} />
        </span>
      ) : (
        <ShellLink className={styles.open} href={row.href}>
          <Summary row={row} due={due} />
        </ShellLink>
      )}
      <MakeActive row={row} onMakeActive={onMakeActive} />
    </li>
  );
}

interface CourseListProps {
  rows: readonly CourseRow[];
  dueOf: (row: CourseRow) => PathDue | undefined;
  onMakeActive: (row: CourseRow) => void;
}

export function CourseList({ rows, dueOf, onMakeActive }: CourseListProps): JSX.Element {
  return (
    <ul className={`${ui.rows} ${styles.rows}`} aria-label={MY_COURSES_TITLE}>
      {rows.map((row) => (
        <Row key={row.key} row={row} due={dueOf(row)} onMakeActive={() => onMakeActive(row)} />
      ))}
    </ul>
  );
}
