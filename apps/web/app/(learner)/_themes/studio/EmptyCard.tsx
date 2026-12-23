'use client';

import { ClockIcon } from '@open-lms/maker-ui';
import type { JSX, ReactNode } from 'react';
import styles from './empty-card.module.css';
import { SECTION_ICONS } from './section-icons';

const ICON_SIZE = 28;

/** The same open book as in the menu of a phone. */
function CoursesIcon(): JSX.Element {
  return (
    <svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" aria-hidden="true">
      <path d={SECTION_ICONS.courses} />
    </svg>
  );
}

interface EmptyCardProps {
  icon: 'courses' | 'clock';
  title: string;
  text?: string;
  /** The heading's level: 1 where the card is the whole page and nothing else names it. */
  level?: 1 | 2;
  /** What to do about it, such as a button. */
  children?: ReactNode;
}

/** A page or a list with nothing in it: a small card in the middle that says why. */
export function EmptyCard({ icon, title, text, level = 2, children }: EmptyCardProps): JSX.Element {
  const Title = `h${level}` as const;
  return (
    <div className={styles.card}>
      <span className={styles.icon}>
        {icon === 'courses' ? <CoursesIcon /> : <ClockIcon size={ICON_SIZE} strokeWidth={1.5} />}
      </span>
      <Title>{title}</Title>
      {text === undefined ? null : <p>{text}</p>}
      {children}
    </div>
  );
}

export function NoCourses(): JSX.Element {
  return (
    <EmptyCard
      icon="courses"
      title="No courses yet"
      text="When someone enrolls you in a course, it shows here."
    />
  );
}
