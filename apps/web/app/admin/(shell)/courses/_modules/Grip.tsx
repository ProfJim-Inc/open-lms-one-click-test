'use client';

import type { JSX, PointerEvent } from 'react';
import * as S from './editor-styles';

const DOTS = [7, 12, 17].flatMap((y) => [9, 15].map((x) => ({ x, y })));

export interface GripProps {
  of: 'module' | 'item';
  onGrab: (event: PointerEvent) => void;
}

/** The six dots something is dragged by. Hidden from screen readers: the menu moves it for them. */
export function Grip({ of, onGrab }: GripProps): JSX.Element {
  return (
    <S.Grip data-of={of} aria-hidden="true" onPointerDown={onGrab}>
      <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" focusable="false">
        {DOTS.map(({ x, y }) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={1.5} />
        ))}
      </svg>
    </S.Grip>
  );
}
