import type { JSX, ReactNode } from 'react';
import * as S from './entry-styles';

export interface ByWidthProps {
  wide: ReactNode;
  phone: ReactNode;
}

/** Words the design gives differently on a phone. Only one of the two is ever shown or read out. */
export const ByWidth = ({ wide, phone }: ByWidthProps): JSX.Element =>
  wide === phone ? (
    <>{wide}</>
  ) : (
    <>
      <S.OnWide>{wide}</S.OnWide>
      <S.OnPhone>{phone}</S.OnPhone>
    </>
  );
