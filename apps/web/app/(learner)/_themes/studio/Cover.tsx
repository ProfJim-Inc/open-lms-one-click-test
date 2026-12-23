import type { JSX } from 'react';
import styles from './cover.module.css';

const LOOKS = 4;

/** The same course always gets the same cover. */
const lookOf = (id: string): number =>
  [...id].reduce((sum, letter) => (sum * 41 + letter.charCodeAt(0)) % 9973, 7) % LOOKS;

/** A drawn cover, because courses have no picture of their own yet. It says nothing, so it is hidden. */
export function Cover({ id }: { id: string }): JSX.Element {
  return (
    <span className={styles.cover} data-cover data-look={lookOf(id)} aria-hidden="true">
      <svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice">
        <circle cx="88" cy="26" r="16" />
        <path d="M-10 90C20 40 44 58 66 62S108 40 130 48V90z" />
        <path d="M-10 90C10 66 40 74 70 78s40-10 60-8V90z" />
      </svg>
    </span>
  );
}
