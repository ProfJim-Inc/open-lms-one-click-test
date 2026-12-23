import type { JSX } from 'react';
import { LocalDate } from '../../_courses/LocalDate';
import type { CourseTotals, RecentCourse } from '../../_learning/model';
import { Chart, NoFigure, Stat } from './analytics-parts';
import styles from './analytics.module.css';
import ui from './ui.module.css';

const MINUTE = 60;

/** Only videos and packages record time, so none at all is a dash rather than a zero. */
function TimeSpent({ seconds }: { seconds: number }): JSX.Element {
  if (seconds <= 0) {
    return <NoFigure why="No time recorded yet" />;
  }
  const minutes = Math.floor(seconds / MINUTE);
  const hours = Math.floor(minutes / MINUTE);
  return (
    <>
      {hours === 0 ? null : (
        <>
          {hours}
          <small>h</small>{' '}
        </>
      )}
      {minutes === 0 ? '<1' : minutes % MINUTE}
      <small>min</small>
    </>
  );
}

function Finished({ courses }: { courses: CourseTotals }): JSX.Element {
  const points = courses.months.map(({ id, label, finished }) => ({ id, label, value: finished }));
  // Even, so the mark halfway up is a whole number of courses too.
  const top = Math.max(1, Math.ceil(Math.max(...points.map(({ value }) => value)) / 2)) * 2;
  return (
    <section className={styles.panel}>
      <h2>Courses finished each month</h2>
      {courses.finished === 0 ? (
        <p>Finish a course to see it here.</p>
      ) : (
        <Chart points={points} top={top} />
      )}
    </section>
  );
}

function Recent({ recent }: { recent: readonly RecentCourse[] }): JSX.Element {
  return (
    <section className={styles.sessions}>
      <h2>Recent courses</h2>
      {recent.length === 0 ? <p>Courses you open show here.</p> : null}
      <ul>
        {recent.map(({ id, title, at, percent }) => (
          <li key={id}>
            <span className={ui.text}>
              <b>{title}</b>
              <span>
                <LocalDate iso={at} short />
              </span>
            </span>
            <strong>{percent === null ? 'Done' : `${percent}%`}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What all the person's courses add up to. */
export function CourseProgress({ courses }: { courses: CourseTotals }): JSX.Element {
  const { finished, inProgress, notStarted, timeSpentSeconds } = courses;
  if (finished + inProgress + notStarted === 0) {
    return (
      <section className={`${styles.panel} ${styles.none}`}>
        <h2>No courses yet</h2>
        <p>Your progress shows here once you have a course.</p>
      </section>
    );
  }
  return (
    <>
      <dl className={styles.stats} aria-label="Summary">
        <Stat label="Finished">{finished}</Stat>
        <Stat label="In progress">{inProgress}</Stat>
        <Stat label="Not started">{notStarted}</Stat>
        <Stat label="Time spent">
          <TimeSpent seconds={timeSpentSeconds} />
        </Stat>
      </dl>
      <div className={styles.two}>
        <Finished courses={courses} />
        <Recent recent={courses.recent} />
      </div>
    </>
  );
}
