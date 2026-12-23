'use client';

import { useEffect, useRef, useState, type JSX, type RefObject } from 'react';
import type { MyCourseList } from '../../../_api/my-course';
import { VisuallyHidden } from '../../../admin/_ui/parts';
import type { CourseRow } from '../../_courses/course-row';
import { hasNoCourses } from '../../_courses/no-courses';
import { dueOfRow, groupCourses, type Grouped, type PathDue } from '../../_courses/path-groups';
import { useCoursePages, type CoursePages } from '../../_courses/use-course-pages';
import { MY_COURSES_TITLE } from '../../_ui/routes';
import type { CoursesProps } from '../types';
import { ActiveCourse } from './ActiveCourse';
import { CourseList } from './CourseList';
import styles from './courses.module.css';
import { NoCourses } from './EmptyCard';
import { MoreCourses } from './MoreCourses';
import { PathList } from './PathList';
import ui from './ui.module.css';

type OpenRow = CourseRow & { href: string };
const canOpen = (row: CourseRow): row is OpenRow => row.href !== null;

interface ActiveChoice extends Grouped {
  picked: string | null;
}

/** The course picked, else the next one of the most urgent path, else one started, else the newest. */
function activeOf({ groups, singles, picked }: ActiveChoice): OpenRow | undefined {
  const urgent = groups.filter((group) => !group.isDone);
  const inPaths = urgent.flatMap(({ steps }) => steps.flatMap(({ row }) => row ?? []));
  const others = singles.filter((row) => row.state !== 'completed').filter(canOpen);
  const chosen = [...inPaths, ...others].filter(canOpen).find((row) => row.key === picked);
  if (chosen === undefined && urgent[0] !== undefined) {
    // While its next course is not known, no later one takes the place.
    const next = urgent[0].steps[0]?.row;
    return next && canOpen(next) ? next : undefined;
  }
  return chosen ?? others.find((row) => row.state === 'in_progress') ?? others[0];
}

interface Active {
  row: OpenRow | undefined;
  pick: (key: string) => void;
  /** Keeps the same one while more of this list loads, also when one already started comes in. */
  hold: () => void;
}

function useActive(first: MyCourseList, grouped: Grouped): Active {
  const [picked, setPicked] = useState<string | null>(null);
  const [held, setHeld] = useState<{ key: string; first: MyCourseList } | null>(null);
  const kept = held?.first === first ? held.key : null;
  const row = activeOf({ ...grouped, picked: picked ?? kept });
  return { row, pick: setPicked, hold: () => setHeld(row ? { key: row.key, first } : null) };
}

/** Moves focus to the first course a new page added that is on screen, or its row when it is no link. */
function useFocusAdded(root: RefObject<HTMLElement | null>, pages: CoursePages): void {
  const { firstAdded, items } = pages;
  useEffect(() => {
    if (firstAdded < 0) {
      return;
    }
    const added = new Set(items.slice(firstAdded).map((item) => item.enrolmentId));
    const rows = [...(root.current?.querySelectorAll<HTMLElement>('[data-course]') ?? [])];
    const row = rows.find((each) => added.has(each.dataset.course ?? ''));
    const target = row?.querySelector<HTMLElement>('a') ?? row ?? root.current;
    if (target && !(target instanceof HTMLAnchorElement)) {
      target.tabIndex = -1;
    }
    target?.focus();
    // A page adds its courses at once, so where they start changes whenever they do.
  }, [firstAdded]);
}

interface FilterProps {
  showFinished: boolean;
  onChange: (showFinished: boolean) => void;
}

function Filter({ showFinished, onChange }: FilterProps): JSX.Element {
  return (
    <div className={ui.pills} role="group" aria-label="Show">
      {[false, true].map((finished) => (
        <button
          key={String(finished)}
          type="button"
          className={ui.pill}
          aria-pressed={showFinished === finished}
          onClick={() => onChange(finished)}
        >
          {finished ? 'Finished' : 'To do'}
        </button>
      ))}
    </div>
  );
}

interface EmptyProps {
  showFinished: boolean;
  active: boolean;
  /** The server holds more courses than are listed, so nobody knows yet that there is nothing. */
  moreToLoad: boolean;
}

function Empty({ showFinished, active, moreToLoad }: EmptyProps): JSX.Element {
  const toDo = active ? 'New courses show here.' : 'Nothing to do right now.';
  const all = showFinished ? 'Courses you finish show here.' : toDo;
  return <p className={ui.empty}>{moreToLoad ? 'None among the courses shown so far.' : all}</p>;
}

function Shown({ pages }: { pages: CoursePages }): JSX.Element {
  return (
    <VisuallyHidden role="status">
      {pages.firstAdded >= 0 ? `Showing ${pages.items.length} courses.` : ''}
    </VisuallyHidden>
  );
}

interface AssignedProps extends Grouped {
  active: OpenRow | undefined;
  dueOf: (row: CourseRow) => PathDue | undefined;
  onMakeActive: (row: CourseRow) => void;
  moreToLoad: boolean;
}

/** What is to do or what is finished: the learning paths first, then the other courses. */
function Assigned(props: AssignedProps): JSX.Element {
  const { groups, singles, active, dueOf, onMakeActive, moreToLoad } = props;
  const [showFinished, setShowFinished] = useState(false);
  const paths = groups.filter((group) => group.isDone === showFinished);
  const rows = singles.filter(
    (row) => (row.state === 'completed') === showFinished && (showFinished || row !== active),
  );
  return (
    <>
      <div className={styles.head}>
        <h2 id="assigned">Assigned to you</h2>
        <Filter showFinished={showFinished} onChange={setShowFinished} />
      </div>
      <PathList groups={paths} activeKey={active?.key} onMakeActive={onMakeActive} />
      {paths.length === 0 && rows.length === 0 ? (
        <Empty showFinished={showFinished} active={active !== undefined} moreToLoad={moreToLoad} />
      ) : null}
      {paths.length > 0 && rows.length > 0 ? (
        <h3 className={styles.others}>Other courses</h3>
      ) : null}
      {rows.length === 0 ? null : (
        <CourseList rows={rows} dueOf={dueOf} onMakeActive={onMakeActive} />
      )}
    </>
  );
}

/** One active course at the top, the rest below. The choice lasts until the page is left. */
function Listed({ first, due, paths, next }: CoursesProps): JSX.Element {
  const { pages, more } = useCoursePages(first);
  const root = useRef<HTMLDivElement>(null);
  useFocusAdded(root, pages);
  const grouped = groupCourses(next ? [...pages.items, next] : pages.items, paths);
  const { row: active, pick, hold } = useActive(first, grouped);
  const showMore = (): void => {
    hold();
    more();
  };
  const dueOf = (row: CourseRow): PathDue | undefined => {
    const day = due?.[row.key];
    return day === undefined ? dueOfRow(grouped.groups, row) : { at: day, overdue: false };
  };
  return (
    <div ref={root} className={styles.listed}>
      {active === undefined ? null : <ActiveCourse row={active} due={dueOf(active)} />}
      <section aria-labelledby="assigned">
        {paths === null ? (
          <p className={`${ui.empty} ${styles.note}`} role="status">
            Your learning paths could not load. Your courses are all here.
          </p>
        ) : null}
        <Assigned
          {...grouped}
          active={active}
          dueOf={dueOf}
          onMakeActive={({ key }) => pick(key)}
          moreToLoad={pages.cursor !== null}
        />
        <MoreCourses pages={pages} more={showMore} />
      </section>
      <Shown pages={pages} />
    </div>
  );
}

export function Courses(props: CoursesProps): JSX.Element {
  if (hasNoCourses(props.first)) {
    return (
      <>
        <VisuallyHidden as="h1">{MY_COURSES_TITLE}</VisuallyHidden>
        <NoCourses />
      </>
    );
  }
  return (
    <div className={`${ui.pane} ${styles.courses}`}>
      <h1 className={ui.title}>{MY_COURSES_TITLE}</h1>
      <Listed {...props} />
    </div>
  );
}
