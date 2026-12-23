import type { JSX } from 'react';
import { LEVEL_LABELS, levelOf, type Coach, type LearnerHome, type Skill } from '../../_home/model';
import { TOP_LEVEL } from '../../_learning/model';
import { ShellLink } from '../../../admin/_ui/parts';
import { CardPages } from './CardPages';
import { TalkButton } from './CoachTalk';
import styles from './home.module.css';
import { HomeCourses } from './HomeCourses';
import { HomeFrame } from './HomeFrame';
import { Score } from './Score';

function CoachPanel({ coach }: { coach: Coach }): JSX.Element {
  return (
    <section className={styles.coach} aria-label="Your coach">
      {coach.image === null ? (
        <span className={styles.initial} aria-hidden="true">
          {coach.name.charAt(0)}
        </span>
      ) : (
        <img src={coach.image} alt={coach.name} />
      )}
      <TalkButton coach={coach} />
    </section>
  );
}

/** The score, or the level of the profile while there is no score. */
function SkillScore({ score, standing }: Pick<Skill, 'score' | 'standing'>): JSX.Element {
  const level = standing?.level ?? null;
  if (score !== null || level === null) {
    return <Score score={score} none="No score yet" />;
  }
  return (
    <p className={styles.score}>
      <span className={styles.hidden}>Level </span>
      {level}
      <small>/{TOP_LEVEL}</small>
    </p>
  );
}

function PulseIcon(): JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12h4l3-8 4 16 3-8h4" />
    </svg>
  );
}

function SkillCard({ skill }: { skill: Skill }): JSX.Element {
  const level = levelOf(skill);
  return (
    <li className={styles.card}>
      <h2>{skill.title}</h2>
      {level === null ? null : (
        <span
          className={styles.dot}
          data-level={level}
          role="img"
          aria-label={LEVEL_LABELS[level]}
        />
      )}
      <SkillScore score={skill.score} standing={skill.standing} />
      <div className={styles.actions}>
        <ShellLink
          className={styles.upskill}
          href={skill.href}
          aria-label={`Upskill in ${skill.title}`}
        >
          Upskill
        </ShellLink>
        <ShellLink
          className={styles.analytics}
          href={`/analytics?skill=${skill.id}`}
          aria-label={`Analytics for ${skill.title}`}
        >
          <PulseIcon />
        </ShellLink>
      </div>
    </li>
  );
}

const countOf = ({ skills, courses }: LearnerHome): number =>
  skills.length || (courses?.length ?? 0);

/** The skills, or the courses while there are none. */
function Cards({ home }: { home: LearnerHome }): JSX.Element {
  const { skills, courses = null, hasFinishedAll = false } = home;
  if (skills.length === 0) {
    return <HomeCourses courses={courses} hasFinishedAll={hasFinishedAll} />;
  }
  const cards = skills.map((skill) => <SkillCard key={skill.id} skill={skill} />);
  return <CardPages label="Your skills" cards={cards} />;
}

/** The coach beside the cards. With no coach they take it all, and with no cards a word on why. */
export function Home({ home }: { home: LearnerHome }): JSX.Element {
  const { coach } = home;
  const count = countOf(home);
  const cards = <Cards home={home} />;
  return (
    <>
      <h1 className={styles.hidden}>Home</h1>
      {coach === null && count === 0 ? (
        cards
      ) : (
        <HomeFrame coach={coach === null ? null : <CoachPanel coach={coach} />} count={count}>
          {cards}
        </HomeFrame>
      )}
    </>
  );
}
