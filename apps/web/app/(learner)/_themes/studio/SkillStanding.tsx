import type { JSX } from 'react';
import { ShellLink } from '../../../admin/_ui/parts';
import {
  shortDay,
  TOP_LEVEL,
  type Practice,
  type PracticeScores,
  type SkillProgress,
  type Standing,
} from '../../_learning/model';
import { MY_COURSES_PATH } from '../../_ui/routes';
import { Chart, NoFigure, Stat } from './analytics-parts';
import styles from './analytics.module.css';
import ui from './ui.module.css';

const LISTED = 4;
const TOP_SCORE = 100;

function Scores({ practice }: { practice: PracticeScores }): JSX.Element {
  const { sessions, average, improvement, recent } = practice;
  return (
    <dl className={styles.stats} aria-label="Summary">
      <Stat label="Sessions">{sessions}</Stat>
      <Stat label="Latest score">
        {recent.at(-1)?.score}
        <small>/100</small>
      </Stat>
      <Stat label="Average">
        {average}
        <small>/100</small>
      </Stat>
      <Stat label="Improvement">
        {improvement === null ? (
          <NoFigure why="Not enough sessions yet" />
        ) : (
          `${improvement > 0 ? '+' : ''}${improvement}`
        )}
      </Stat>
    </dl>
  );
}

function Sessions({ recent }: { recent: readonly Practice[] }): JSX.Element {
  return (
    <section className={styles.sessions}>
      <h2>Recent roleplays</h2>
      <ul>
        {recent
          .slice(-LISTED)
          .reverse()
          .map(({ id, title, date, score }) => (
            <li key={id}>
              <span className={ui.text}>
                <b>{title}</b>
                <span>{shortDay(date)}</span>
              </span>
              <strong>{score}</strong>
            </li>
          ))}
      </ul>
    </section>
  );
}

function Practiced({ practice }: { practice: PracticeScores }): JSX.Element {
  const { recent } = practice;
  const points = recent.map(({ id, date, score }) => ({ id, label: shortDay(date), value: score }));
  return (
    <>
      <Scores practice={practice} />
      <div className={styles.two}>
        <section className={styles.panel}>
          <h2>Score over time</h2>
          {points.length === 1 ? (
            <p>Practice once more to see how your score changes.</p>
          ) : (
            <Chart points={points} top={TOP_SCORE} />
          )}
        </section>
        <Sessions recent={recent} />
      </div>
    </>
  );
}

function Level({ value, why }: { value: number | null; why: string }): JSX.Element {
  return value === null ? (
    <NoFigure why={why} />
  ) : (
    <>
      {value}
      <small>/{TOP_LEVEL}</small>
    </>
  );
}

function Levels({ level, target }: Standing): JSX.Element {
  return (
    <dl className={styles.stats} data-three aria-label="Summary">
      <Stat label="Your level">
        <Level value={level} why="Not measured yet" />
      </Stat>
      <Stat label="Target for your role">
        <Level value={target} why="No target set" />
      </Stat>
      <Stat label="Levels to go">
        {level === null || target === null ? (
          <NoFigure why="Needs a level and a target" />
        ) : (
          Math.max(0, target - level)
        )}
      </Stat>
    </dl>
  );
}

/** One skill: its scores once there are any, else the level and target of the profile. */
export function SkillStanding({ skill }: { skill: SkillProgress }): JSX.Element {
  if (skill.practice !== null) {
    return <Practiced practice={skill.practice} />;
  }
  return (
    <>
      <Levels level={skill.level} target={skill.target} />
      <section className={`${styles.panel} ${styles.none}`}>
        <h2>No scores yet</h2>
        <p>There are no practice scores for this skill.</p>
        <ShellLink className={ui.button} data-solid href={MY_COURSES_PATH}>
          Open my courses
        </ShellLink>
      </section>
    </>
  );
}
