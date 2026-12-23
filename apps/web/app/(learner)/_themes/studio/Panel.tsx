import type { JSX, ReactNode } from 'react';
import styles from './panel.module.css';
import ui from './ui.module.css';

export function Panel({ children }: { children: ReactNode }): JSX.Element {
  return <div className={`${ui.pane} ${styles.panel}`}>{children}</div>;
}
