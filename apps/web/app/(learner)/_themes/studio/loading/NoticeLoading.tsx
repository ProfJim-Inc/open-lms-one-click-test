import type { JSX } from 'react';
import styles from '../empty-card.module.css';
import { Line, Shape } from './pieces';

export function NoticeLoading(): JSX.Element {
  return (
    <div className={styles.card}>
      <Shape className={styles.icon} />
      <h1>
        <Line width="120px" />
      </h1>
      <p>
        <Line width="250px" />
      </p>
    </div>
  );
}
