import type { JSX } from 'react';
import styles from '../analytics.module.css';
import ui from '../ui.module.css';
import { Line, Shape, Times } from './pieces';

const STATS = 4;
const SESSIONS = 4;

function SessionsShape(): JSX.Element {
  return (
    <div className={styles.sessions}>
      <h2>
        <Line width="130px" />
      </h2>
      <ul>
        <Times count={SESSIONS}>
          <li>
            <span className={ui.text}>
              <b>
                <Line width="70%" />
              </b>
              <span>
                <Line width="60px" />
              </span>
            </span>
            <strong>
              <Line width="40px" />
            </strong>
          </li>
        </Times>
      </ul>
    </div>
  );
}

export function AnalyticsLoading(): JSX.Element {
  return (
    <div className={`${ui.pane} ${styles.analytics}`}>
      <div className={styles.head}>
        <h1 className={ui.title}>
          <Line width="130px" />
        </h1>
      </div>
      <dl className={styles.stats}>
        <Times count={STATS}>
          <div>
            <dt>
              <Line width="80px" />
            </dt>
            <dd>
              <Line width="70px" />
            </dd>
          </div>
        </Times>
      </dl>
      <div className={styles.two}>
        <div className={styles.panel}>
          <h2>
            <Line width="180px" />
          </h2>
          <Shape className={styles.chart} />
        </div>
        <SessionsShape />
      </div>
    </div>
  );
}
