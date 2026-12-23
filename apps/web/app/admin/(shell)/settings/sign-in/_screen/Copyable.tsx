'use client';

import { CopyButton, InlineCode } from '@open-lms/maker-ui';
import type { JSX, Ref } from 'react';
import * as S from './styles';

export interface CopyableProps {
  label: string;
  value: string;
  /** What the button that copies the value is called. */
  copy: string;
  copyRef?: Ref<HTMLButtonElement>;
}

/** A value to copy elsewhere, shown whole: it wraps where a field would cut it short. */
export function Copyable({ label, value, copy, copyRef }: CopyableProps): JSX.Element {
  return (
    <S.CopyBox>
      <S.CopyText>
        <S.Term>{label}</S.Term>
        <InlineCode size="md">{value}</InlineCode>
      </S.CopyText>
      <CopyButton ref={copyRef} size="sm" text={value} label={copy} />
    </S.CopyBox>
  );
}
