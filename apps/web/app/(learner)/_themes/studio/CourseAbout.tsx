import type { JSX } from 'react';
import { ShellLink } from '../../../admin/_ui/parts';
import { LocalDate } from '../../_courses/LocalDate';
import { longDay, nextItemOf, progressOf, type Course } from '../../_learning/model';
import { Cover } from './Cover';
import styles from './course.module.css';
import ui from './ui.module.css';

/** More than this, and a line for each item is too thin to see. */
const MOST_STEPS = 24;

function Facts({ course }: { course: Course }): JSX.Element {
  const { done, total } = progressOf(course);
  return (
    <dl className={styles.facts}>
      <div>
        <dt>Modules</dt>
        <dd>{course.modules.length}</dd>
      </div>
      <div>
        <dt>Items</dt>
        <dd>
          {done} of {total} done
        </dd>
      </div>
      {course.due === null ? null : (
        <div>
          <dt>Due</dt>
          <dd>{longDay(course.due)}</dd>
        </div>
      )}
      {course.certificateAt === null ? null : (
        <div>
          <dt>Certificate</dt>
          <dd>At {course.certificateAt}%</dd>
        </div>
      )}
    </dl>
  );
}

function Steps({ done, total }: { done: number; total: number }): JSX.Element {
  const parts =
    total > MOST_STEPS
      ? [done, total - done].filter((size) => size > 0)
      : Array.from({ length: total }, () => 1);
  const full = total > MOST_STEPS ? Math.min(done, 1) : done;
  return (
    <div className={styles.steps} aria-hidden="true">
      {parts.map((size, index) => (
        <i key={index} data-done={index < full} style={{ flexGrow: size }} />
      ))}
    </div>
  );
}

/** Completed is completed: what was added since then is there to open, not to catch up on. */
function Finished({ course }: { course: Course }): JSX.Element | null {
  if (course.finishedOn === null) {
    return null;
  }
  const { done, total } = progressOf(course);
  const added = total - done;
  return (
    <div className={styles.finished}>
      <p>
        Completed <LocalDate iso={course.finishedOn} />
      </p>
      {added === 0 ? null : (
        <p>
          {added === 1 ? '1 item was' : `${added} items were`} added since then. The course stays
          completed.
        </p>
      )}
    </div>
  );
}

export function CourseAbout({ course }: { course: Course }): JSX.Element {
  const { done, total, percent } = progressOf(course);
  const next = nextItemOf(course);
  return (
    <aside className={styles.side} aria-label="Course details">
      <Cover id={course.id} />
      {course.summary ? <p className={styles.summary}>{course.summary}</p> : null}
      <Finished course={course} />
      <p className={styles.percent}>
        {percent}
        <small>%</small>
      </p>
      <Steps done={done} total={total} />
      <p className={styles.ends}>
        <span>
          {done} of {total} done
        </span>
        {course.due === null ? null : <span>Due {longDay(course.due)}</span>}
      </p>
      <Facts course={course} />
      {next === undefined ? null : (
        <ShellLink className={`${ui.button} ${styles.go}`} data-solid href={next.href}>
          {done === 0 && !next.started ? 'Start' : 'Continue'}
        </ShellLink>
      )}
    </aside>
  );
}
