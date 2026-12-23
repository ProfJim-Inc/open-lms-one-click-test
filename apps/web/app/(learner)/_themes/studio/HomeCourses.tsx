import type { JSX } from 'react';
import { ShellLink } from '../../../admin/_ui/parts';
import { RetryButton } from '../../../admin/_ui/StateActions';
import type { CourseCard } from '../../_home/model';
import { CardPages } from './CardPages';
import { EmptyCard, NoCourses } from './EmptyCard';
import styles from './home.module.css';
import { Score } from './Score';

const STATE: Readonly<Record<CourseCard['state'], string>> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
};

function Card({ course }: { course: CourseCard }): JSX.Element {
  return (
    <li className={styles.card}>
      <h2>{course.title}</h2>
      <span
        className={styles.dot}
        data-level={course.state}
        role="img"
        aria-label={STATE[course.state]}
      />
      <Score score={course.percent} none="Not started yet" />
      <div className={styles.actions}>
        <ShellLink
          className={styles.upskill}
          href={course.href}
          aria-label={`Upskill in ${course.title}`}
        >
          Upskill
        </ShellLink>
      </div>
    </li>
  );
}

interface HomeCoursesProps {
  courses: readonly CourseCard[] | null;
  hasFinishedAll: boolean;
}

/** The person's courses in the place of the skills, while no skills are connected. */
export function HomeCourses({ courses, hasFinishedAll }: HomeCoursesProps): JSX.Element {
  if (courses === null) {
    return (
      <div className={styles.none}>
        <EmptyCard icon="courses" title="Your courses could not load.">
          <RetryButton />
        </EmptyCard>
      </div>
    );
  }
  if (courses.length === 0) {
    return (
      <div className={styles.none}>
        {hasFinishedAll ? (
          <EmptyCard icon="courses" title="You have finished all your courses." />
        ) : (
          <NoCourses />
        )}
      </div>
    );
  }
  const cards = courses.map((course) => <Card key={course.id} course={course} />);
  return <CardPages label="Your courses" cards={cards} />;
}
