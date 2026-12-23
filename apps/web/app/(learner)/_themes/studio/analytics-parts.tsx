import type { JSX, ReactNode } from 'react';
import styles from './analytics.module.css';

export function Stat({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Stands where a figure would, and says why there is none. */
export function NoFigure({ why }: { why: string }): JSX.Element {
  return <span className={styles.dash} role="img" aria-label={why} />;
}

export interface Point {
  id: string;
  label: string;
  value: number;
}

const FULL = 100;

/** The line stretches with the panel. Dots and text sit on top of it, so they never stretch. */
export function Chart({ points, top }: { points: readonly Point[]; top: number }): JSX.Element {
  const placed = points.map((point, index) => ({
    ...point,
    x: (index / Math.max(1, points.length - 1)) * FULL,
    y: (point.value / top) * FULL,
  }));
  return (
    <div className={styles.chart}>
      {[top, top / 2, 0].map((mark) => (
        <span
          key={mark}
          className={styles.mark}
          style={{ bottom: `${(mark / top) * FULL}%` }}
          aria-hidden="true"
        >
          {mark}
        </span>
      ))}
      <div className={styles.plot}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={placed.map(({ x, y }) => `${x},${FULL - y}`).join(' ')} />
        </svg>
        <ol>
          {placed.map(({ id, label, value, x, y }) => (
            <li key={id} style={{ left: `${x}%` }}>
              <b style={{ bottom: `${y}%` }}>{value}</b>
              <span>{label}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
