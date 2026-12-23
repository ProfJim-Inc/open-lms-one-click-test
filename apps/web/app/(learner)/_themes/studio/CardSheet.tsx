'use client';

import { useId, type JSX, type ReactNode, type RefObject } from 'react';
import { cardGridCss } from './card-grid-css';
import styles from './card-pages.module.css';

interface CardSheetProps {
  count: number;
  /** The card, from 0, whose page is open. */
  first?: number;
  label?: string;
  /** What is over the cards where they turn. It has `data-turn`, to be hidden where they do not. */
  turn: ReactNode;
  space?: RefObject<HTMLDivElement | null>;
  /** The cards, each a list item. */
  children: ReactNode;
}

/** The panel with the cards of one page, laid out by the rule in card-grid.ts. */
export function CardSheet(props: CardSheetProps): JSX.Element {
  const { count, first = 0, label, turn, space, children } = props;
  const id = useId();
  return (
    <div ref={space} className={styles.space}>
      <style>{cardGridCss(count, first, id)}</style>
      <div className={styles.pages} data-cards={id}>
        {turn}
        <ul className={styles.list} data-list aria-label={label}>
          {children}
        </ul>
      </div>
    </div>
  );
}
