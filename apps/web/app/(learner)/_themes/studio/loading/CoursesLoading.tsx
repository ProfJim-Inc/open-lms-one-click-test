import type { JSX } from 'react';
import styles from '../courses.module.css';
import ui from '../ui.module.css';
import { Line, Shape, Times } from './pieces';

/** Enough to reach the end of a common screen. */
const ROWS = 5;

function ActiveShape(): JSX.Element {
  return (
    <div className={styles.active}>
      <Shape isCover />
      <div className={styles.about}>
        <p>
          <Line width="90px" />
        </p>
        <h2>
          <Line width="70%" />
        </h2>
      </div>
      <div className={styles.progress}>
        <Shape className={styles.meter} />
        <p>
          <Line width="60%" />
        </p>
      </div>
      <Shape className={`${ui.button} ${styles.go}`}>Continue</Shape>
    </div>
  );
}

function RowShape(): JSX.Element {
  return (
    <li className={`${ui.row} ${styles.row}`}>
      <span className={styles.open}>
        <Shape isCover />
        <span className={ui.text}>
          <b>
            <Line width="60%" />
          </b>
          <span>
            <Line width="40%" />
          </span>
        </span>
      </span>
      <Shape className={`${ui.button} ${styles.pick}`}>Make active</Shape>
    </li>
  );
}

export function CoursesLoading(): JSX.Element {
  return (
    <div className={`${ui.pane} ${styles.courses}`}>
      <h1 className={ui.title}>
        <Line width="160px" />
      </h1>
      <div className={styles.listed}>
        <ActiveShape />
        <div>
          <div className={styles.head}>
            <h2>
              <Line width="130px" />
            </h2>
            <div className={ui.pills}>
              <Shape className={ui.pill}>To do</Shape>
              <Shape className={ui.pill}>Finished</Shape>
            </div>
          </div>
          <ul className={`${ui.rows} ${styles.rows}`}>
            <Times count={ROWS}>
              <RowShape />
            </Times>
          </ul>
        </div>
      </div>
    </div>
  );
}
