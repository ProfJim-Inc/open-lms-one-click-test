import { useState, type JSX } from 'react';
import { ShellLink } from '../../../admin/_ui/parts';
import type { CourseRow } from '../../_courses/course-row';
import { LocalDate } from '../../_courses/LocalDate';
import type { PathGroup, PathStep } from '../../_courses/path-groups';
import { CourseStatus, Due } from './course-status';
import { MakeActive } from './CourseList';
import styles from './courses.module.css';
import { Cover } from './Cover';
import ui from './ui.module.css';

/** A path can hold fifty courses. The page starts with those that come next. */
const SHOWN_FIRST = 5;

interface StepProps {
  step: PathStep;
  activeKey: string | undefined;
  onMakeActive: (row: CourseRow) => void;
}

function StepStatus({ step: { row, completedAt } }: Pick<StepProps, 'step'>): JSX.Element | null {
  if (row !== null) {
    return <CourseStatus row={row} />;
  }
  return completedAt === null ? null : (
    <span>
      Completed <LocalDate iso={completedAt} />
    </span>
  );
}

function Step({ step, activeKey, onMakeActive }: StepProps): JSX.Element {
  const { row } = step;
  const isActive = row !== null && row.key === activeKey;
  const canPick = row !== null && row.state !== 'completed' && !isActive;
  return (
    <li className={`${ui.row} ${styles.row}`} data-course={row?.key}>
      <ShellLink className={styles.open} href={step.href}>
        {step.place === null ? null : <span className={ui.number}>{step.place}</span>}
        <Cover id={row?.key ?? step.id} />
        <span className={ui.text}>
          <b>{step.title}</b>
          <span className={styles.status}>
            <StepStatus step={step} />
          </span>
        </span>
      </ShellLink>
      {isActive ? <span className={styles.now}>Active</span> : null}
      {canPick ? <MakeActive row={row} onMakeActive={() => onMakeActive(row)} /> : null}
    </li>
  );
}

function Standing({ group: { done, total, due, isDone, isWhole } }: { group: PathGroup }) {
  return (
    <p className={styles.status}>
      <span>
        {done} of {total} done
      </span>
      {due === null || isDone ? null : <Due due={due} />}
      {isWhole ? null : <span>Some courses could not load</span>}
    </p>
  );
}

interface PathProps extends Omit<StepProps, 'step'> {
  group: PathGroup;
}

function Path({ group, ...rest }: PathProps): JSX.Element {
  const [all, setAll] = useState(false);
  const { id, title, steps } = group;
  const shown = all ? steps : steps.slice(0, SHOWN_FIRST);
  return (
    <section className={styles.path} aria-labelledby={`path-${id}`}>
      <div className={styles.pathHead}>
        <h3 id={`path-${id}`}>{title}</h3>
        <Standing group={group} />
      </div>
      <ol className={`${ui.rows} ${styles.rows}`} aria-label={`Courses of ${title}, in order`}>
        {shown.map((step) => (
          <Step key={step.id} step={step} {...rest} />
        ))}
      </ol>
      {shown.length < steps.length ? (
        <div className={styles.more}>
          <button type="button" className={ui.button} onClick={() => setAll(true)}>
            Show all {steps.length} in this path
          </button>
        </div>
      ) : null}
    </section>
  );
}

interface PathListProps extends Omit<PathProps, 'group'> {
  groups: readonly PathGroup[];
}

/** The learning paths, most urgent first, each with its courses in the order to take them. */
export function PathList({ groups, ...rest }: PathListProps): JSX.Element {
  return (
    <>
      {groups.map((group) => (
        <Path key={group.id} group={group} {...rest} />
      ))}
    </>
  );
}
