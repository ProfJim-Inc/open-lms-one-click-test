'use client';

import { useRef, useState, type JSX, type ReactNode } from 'react';
import { cardGrid, cardLayouts, pageOf } from './card-grid';
import styles from './card-pages.module.css';
import { CardSheet } from './CardSheet';
import { useWidth } from './use-width';

interface ArrowProps {
  label: string;
  path: string;
  isOff: boolean;
  onPress: () => void;
}

// It stays in the tab order at the end of the pages, so the focus is not lost there.
function Arrow({ label, path, isOff, onPress }: ArrowProps): JSX.Element {
  return (
    <button
      type="button"
      className={styles.arrow}
      aria-label={label}
      aria-disabled={isOff}
      onClick={isOff ? undefined : onPress}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d={path} />
      </svg>
    </button>
  );
}

/** "1 of 2" for every layout: the style sheet shows the one that is true. */
function PageWords({ count, first }: { count: number; first: number }): JSX.Element {
  return (
    <p role="status">
      {cardLayouts(count).map(({ key, grid }) => (
        <span key={key} data-words={key}>
          {`${pageOf(first, grid) + 1} of ${grid.pages}`}
        </span>
      ))}
    </p>
  );
}

interface TurnProps {
  label: string;
  count: number;
  first: number;
  width: number;
  onTurn: (first: number) => void;
}

function Turn({ label, count, first, width, onTurn }: TurnProps): JSX.Element {
  const grid = cardGrid(count, width);
  const page = pageOf(first, grid);
  const turnTo = (next: number) => () => onTurn(next * grid.perPage);
  return (
    <div
      className={styles.turn}
      data-turn
      role="group"
      aria-label={`Pages of ${label.toLowerCase()}`}
    >
      <PageWords count={count} first={first} />
      <Arrow label="Previous" path="M15 6l-6 6 6 6" isOff={page === 0} onPress={turnTo(page - 1)} />
      <Arrow
        label="Next"
        path="M9 6l6 6-6 6"
        isOff={page === grid.pages - 1}
        onPress={turnTo(page + 1)}
      />
    </div>
  );
}

const everTurns = (count: number): boolean => cardLayouts(count).some(({ grid }) => grid.hasArrows);

/** Cards, each a list item, in two rows. More than fit in them turn over like pages. */
export function CardPages({ label, cards }: { label: string; cards: ReactNode[] }): JSX.Element {
  const space = useRef<HTMLDivElement>(null);
  const width = useWidth(space);
  const [turned, setTurned] = useState(0);
  const count = cards.length;
  // A list that got shorter since must not leave an empty page.
  const first = Math.min(turned, Math.max(0, count - 1));
  const turn = everTurns(count) ? (
    <Turn {...{ label, count, first, width }} onTurn={setTurned} />
  ) : null;
  return <CardSheet {...{ label, count, first, turn, space }}>{cards}</CardSheet>;
}
