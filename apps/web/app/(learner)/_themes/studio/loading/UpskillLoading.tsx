import type { JSX } from 'react';
import ui from '../ui.module.css';
import styles from '../upskill.module.css';
import { ItemRow, Line, Shape, Times } from './pieces';

const ROWS = 4;

export function UpskillLoading(): JSX.Element {
  return (
    <div className={`${ui.pane} ${styles.upskill}`}>
      <div className={styles.head}>
        <div className={styles.name}>
          <h1>
            <Line width="50%" />
          </h1>
        </div>
        <div className={`${ui.pills} ${styles.tabs}`}>
          {['Courses', 'Coaches', 'Roleplay', 'Assessments'].map((label) => (
            <Shape key={label} className={`${ui.pill} ${styles.tab}`}>
              {label}
            </Shape>
          ))}
        </div>
      </div>
      <ol className={ui.rows}>
        <Times count={ROWS}>
          <ItemRow />
        </Times>
      </ol>
    </div>
  );
}
