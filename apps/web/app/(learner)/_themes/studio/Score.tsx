import type { JSX } from 'react';
import styles from './home.module.css';

/** The big number of a card, or a dash that says why there is none. */
export function Score({ score, none }: { score: number | null; none: string }): JSX.Element {
  if (score === null) {
    return (
      <p className={styles.score}>
        <span className={styles.dash} role="img" aria-label={none} />
      </p>
    );
  }
  return (
    <p className={styles.score}>
      {score}
      <small>%</small>
    </p>
  );
}
