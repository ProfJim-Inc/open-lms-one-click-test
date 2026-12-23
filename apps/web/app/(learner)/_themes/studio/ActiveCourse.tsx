import { useEffect, useRef, type JSX } from 'react';
import { ShellLink } from '../../../admin/_ui/parts';
import type { CourseRow } from '../../_courses/course-row';
import type { PathDue } from '../../_courses/path-groups';
import { CourseStatus } from './course-status';
import styles from './courses.module.css';
import { Cover } from './Cover';
import ui from './ui.module.css';

interface ActiveCourseProps {
  row: CourseRow & { href: string };
  due?: PathDue;
}

/** The pressed button goes away with its row, so the focus moves to the course that took its place. */
export function ActiveCourse({ row, due }: ActiveCourseProps): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(row.key);
  useEffect(() => {
    if (shown.current !== row.key) {
      shown.current = row.key;
      title.current?.focus();
    }
  }, [row.key]);
  const action = row.state === 'not_started' ? 'Start' : 'Continue';
  return (
    <section className={styles.active} aria-label="Active course" data-course={row.key}>
      <Cover id={row.key} />
      <div className={styles.about}>
        <p>Active course</p>
        <h2 ref={title} tabIndex={-1}>
          {row.title}
        </h2>
      </div>
      <div className={styles.progress}>
        <div className={styles.meter}>
          <i style={{ width: `${row.percent ?? 0}%` }} />
        </div>
        <p className={styles.status}>
          <CourseStatus row={row} due={due} />
        </p>
      </div>
      <ShellLink
        className={`${ui.button} ${styles.go}`}
        data-solid
        href={row.href}
        aria-label={`${action} ${row.title}`}
      >
        {action}
      </ShellLink>
    </section>
  );
}
