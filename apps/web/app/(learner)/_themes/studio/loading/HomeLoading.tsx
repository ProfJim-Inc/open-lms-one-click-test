import type { JSX } from 'react';
import { CardSheet } from '../CardSheet';
import sheet from '../card-pages.module.css';
import styles from '../home.module.css';
import { HomeFrame } from '../HomeFrame';
import { Line, Shape } from './pieces';

/** How many there will be is not known. Eight are one full page in most windows. */
const CARDS = 8;

function CoachShape(): JSX.Element {
  return (
    <div className={styles.coach}>
      <Shape className={styles.initial} />
      <Shape className={styles.talk}>Talk to your coach</Shape>
    </div>
  );
}

function CardShape(): JSX.Element {
  return (
    <li className={styles.card}>
      <h2>
        <Line width="70%" />
      </h2>
      <Shape className={styles.dot} />
      <p className={styles.score}>
        <Line width="58px" />
      </p>
      <div className={styles.actions}>
        <Shape className={styles.upskill}>Upskill</Shape>
      </div>
    </li>
  );
}

export function HomeLoading({ hasCoach = false }: { hasCoach?: boolean }): JSX.Element {
  return (
    <HomeFrame coach={hasCoach ? <CoachShape /> : null} count={CARDS}>
      <CardSheet
        count={CARDS}
        turn={
          <div className={sheet.turn} data-turn>
            <Shape className={sheet.arrow} />
            <Shape className={sheet.arrow} />
          </div>
        }
      >
        {Array.from({ length: CARDS }, (_, index) => (
          <CardShape key={index} />
        ))}
      </CardSheet>
    </HomeFrame>
  );
}
