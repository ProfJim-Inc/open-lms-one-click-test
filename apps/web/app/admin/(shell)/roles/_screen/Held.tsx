'use client';

import { CheckIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { NO, READ, YES, type Level } from '../_copy/matrix';
import * as S from './styles';
import { Tag } from './Tag';

/** A tick, "Read", or a dash. `inWords` writes "No" where no column heading explains a dash. */
export function Held({ level, inWords }: { level: Level; inWords?: boolean }): JSX.Element {
  if (level === 'read') {
    return <Tag>{READ}</Tag>;
  }
  if (level === 'all') {
    return (
      <S.Mark>
        <CheckIcon size={14} />
        <VisuallyHidden>{YES}</VisuallyHidden>
      </S.Mark>
    );
  }
  return inWords ? (
    <S.Muted>{NO}</S.Muted>
  ) : (
    <S.NoMark>
      <span aria-hidden="true">-</span>
      <VisuallyHidden>{NO}</VisuallyHidden>
    </S.NoMark>
  );
}
