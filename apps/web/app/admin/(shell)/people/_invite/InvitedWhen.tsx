'use client';

import { AlertIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { useIsClient } from '../../settings/audit-log/_screen/useIsClient';
import { NO_INVITE } from '../_copy/invites';
import { exactDate, isExpired, sinceInvited, type InviteLine } from './invited-when';
import * as S from './styles';

/** A moment in full, on the reader's own clock once the browser has drawn it. */
export function ExactWhen({ at }: { at: string }): JSX.Element {
  const isClient = useIsClient();
  return <time dateTime={at}>{exactDate(at, isClient ? undefined : 'UTC')}</time>;
}

/** True once the browser knows the link ran out; the server does not say, as its clock may differ. */
export function useExpired(expiresAt: string): boolean {
  const isClient = useIsClient();
  return isClient && isExpired(expiresAt, new Date());
}

/** "3 days ago", once the browser knows what now is. */
export function Since({ at }: { at: string }): JSX.Element | null {
  const isClient = useIsClient();
  return isClient ? <span>{sinceInvited(at, new Date())}</span> : null;
}

/** Under a status in the list: "Invited 3 days ago", with the exact time behind it, or no invite. */
export function InvitedWhen({ invite }: { invite: InviteLine | null }): JSX.Element {
  if (invite === null) {
    return <S.When>{NO_INVITE}</S.When>;
  }
  return (
    <S.When title={invite.exact} data-problem={invite.problem || undefined}>
      {/* Not by colour alone: the words say what is wrong, and the mark draws the eye to them. */}
      {invite.problem ? <AlertIcon size={12} /> : null}
      {invite.text}
    </S.When>
  );
}
