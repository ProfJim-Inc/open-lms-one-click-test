import type { JSX, ReactNode } from 'react';
import styles from './home.module.css';
import ui from './ui.module.css';

/** Up to four cards are tall. More of them get lower, and the sheet with the coach gets wider. */
const ROOMY_UP_TO = 4;

interface HomeFrameProps {
  /** Null where no coach is set: the cards then take it all. */
  coach: ReactNode;
  count: number;
  children: ReactNode;
}

/** Where the coach and the cards stand on the home. */
export function HomeFrame({ coach, count, children }: HomeFrameProps): JSX.Element {
  return (
    <div
      className={`${ui.pane} ${styles.home}`}
      data-coach={coach === null ? 'off' : 'on'}
      data-size={count > ROOMY_UP_TO ? 'compact' : 'roomy'}
    >
      {coach}
      {children}
    </div>
  );
}
