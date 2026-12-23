'use client';

import { InlineCode } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { TouchCopyButton } from '../../../_ui/TouchButton';
import { COPY_LINK, LINK_COPIED, LINK_LABEL } from '../_copy/invites';
import * as S from './styles';

/** An invite link to pass on by hand, shown whole, with the button that copies it. */
export function InviteLink({ link }: { link: string }): JSX.Element {
  return (
    <S.LinkBox>
      <S.LinkText>
        <S.Term>{LINK_LABEL}</S.Term>
        <InlineCode size="md">{link}</InlineCode>
      </S.LinkText>
      <TouchCopyButton size="sm" text={link} label={COPY_LINK} copiedLabel={LINK_COPIED} />
    </S.LinkBox>
  );
}
