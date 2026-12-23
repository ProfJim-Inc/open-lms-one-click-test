'use client';

import type { JSX } from 'react';
import type { OpenedInvite } from '../../_api/open-invite';
import { stepOf } from '../_state/step';
import { InvitedCard, JoinedCard, NotCheckedCard, NotValidCard } from './cards';
import { CreatePassword } from './CreatePassword';
import type { CreatePassword as Create } from './usePasswordForm';

export interface InviteScreenProps {
  opened: OpenedInvite;
  /** Where sign-in lives. Handed in: the module that knows it is for the server only. */
  signInPath: string;
  /** Creates the first password through this app's own server, for the link the page is behind. */
  createPassword: Create;
}

/** The page behind an invite link: who is invited into what, and the one way on. */
export function InviteScreen({
  opened,
  signInPath,
  createPassword,
}: InviteScreenProps): JSX.Element {
  if (opened.kind === 'open') {
    const open = { invite: opened.invite, signInPath };
    return stepOf(opened) === 'password' ? (
      <CreatePassword {...open} createPassword={createPassword} />
    ) : (
      <InvitedCard {...open} />
    );
  }
  if (opened.kind === 'joined') {
    return <JoinedCard signInPath={signInPath} />;
  }
  return opened.kind === 'unavailable' ? <NotCheckedCard /> : <NotValidCard />;
}
