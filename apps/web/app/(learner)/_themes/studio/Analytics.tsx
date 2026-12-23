'use client';

import { useEffect, useRef, useState, type JSX } from 'react';
import type { Learning } from '../../_learning/model';
import styles from './analytics.module.css';
import { CourseProgress } from './CourseProgress';
import { SkillStanding } from './SkillStanding';
import ui from './ui.module.css';

interface PickerProps {
  skills: Learning['skills'];
  /** Undefined while all courses are shown. */
  open: string | undefined;
  onPick: (skill: string | undefined) => void;
}

function Picker({ skills, open, onPick }: PickerProps): JSX.Element {
  const pills = useRef<HTMLDivElement>(null);
  // On a phone the choices are one line that scrolls, so bring the open one into view.
  useEffect(() => {
    const line = pills.current;
    const pill = line?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (line && pill) {
      line.scrollLeft = pill.offsetLeft - (line.clientWidth - pill.offsetWidth) / 2;
    }
  }, [open]);
  return (
    <div ref={pills} className={ui.pills} role="group" aria-label="Show">
      {[{ id: undefined, title: 'All courses' }, ...skills].map(({ id, title }) => (
        <button
          key={id ?? ''}
          type="button"
          className={ui.pill}
          aria-pressed={id === open}
          onClick={() => onPick(id)}
        >
          {title}
        </button>
      ))}
    </div>
  );
}

interface AnalyticsProps {
  learning: Learning;
  skill?: string;
}

/** All the person's courses together, or one skill of their profile. */
export function Analytics({ learning, skill }: AnalyticsProps): JSX.Element {
  const { courses, skills } = learning;
  const [picked, setPicked] = useState(skill);
  const open = skills.find(({ id }) => id === picked);
  return (
    <div className={`${ui.pane} ${styles.analytics}`}>
      <div className={styles.head}>
        <h1 className={ui.title}>Analytics</h1>
        {skills.length === 0 ? null : <Picker skills={skills} open={open?.id} onPick={setPicked} />}
      </div>
      {open === undefined ? <CourseProgress courses={courses} /> : <SkillStanding skill={open} />}
    </div>
  );
}
