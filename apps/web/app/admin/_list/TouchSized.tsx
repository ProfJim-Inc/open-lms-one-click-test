'use client';

import type { JSX, ReactNode } from 'react';
import * as S from './styles';

export interface TouchSizedProps {
  /** Draws the control; `touch` is true for the one a page as narrow as a phone shows. */
  children: (touch: boolean) => ReactNode;
}

/**
 * A control that is bigger where the page is as narrow as a phone. Both sizes are in the page and
 * the width picks one, as it does between a list's table and its cards, so the first paint is
 * right without waiting for JavaScript.
 */
export function TouchSized({ children }: TouchSizedProps): JSX.Element {
  return (
    <>
      <S.WideOnly>{children(false)}</S.WideOnly>
      <S.NarrowOnly>{children(true)}</S.NarrowOnly>
    </>
  );
}
