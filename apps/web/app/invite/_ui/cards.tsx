'use client';

import type { InviteOpenResponse } from '@open-lms/contracts';
import type { JSX, Ref } from 'react';
import { LEARNER_HOME, PRODUCT_NAME } from '../../admin/_ui/brand';
import { RetryButton } from '../../admin/_ui/StateActions';
import * as C from './copy';
import { InviteCard } from './InviteCard';
import { Wrap } from './styles';
import { ToSignIn } from './ToSignIn';

export interface CardProps {
  titleRef?: Ref<HTMLHeadingElement>;
}

export interface OpenCardProps extends CardProps {
  invite: InviteOpenResponse;
  signInPath: string;
}

const signInOf = ({ invite, signInPath }: OpenCardProps) => ({
  signInPath,
  returnTo: invite.landing,
  email: invite.email,
});

/** Who is invited into what, and the one way on. */
export function InvitedCard(props: OpenCardProps): JSX.Element {
  const { invite, titleRef } = props;
  return (
    <InviteCard
      icon="person"
      from={invite.organisationName}
      title={C.INVITED}
      titleRef={titleRef}
      actions={<ToSignIn {...signInOf(props)} label={C.CONTINUE} />}
    >
      This invite to <Wrap>{invite.organisationName}</Wrap> is for <Wrap>{invite.email}</Wrap>. Sign
      in with that email address to join.
    </InviteCard>
  );
}

/** The password was created here a moment ago: sign-in follows by itself. */
export function CreatedCard(props: OpenCardProps): JSX.Element {
  const { invite, titleRef } = props;
  return (
    <InviteCard
      icon="checkCircle"
      from={invite.organisationName}
      title={C.CREATED}
      titleRef={titleRef}
      actions={<ToSignIn {...signInOf(props)} label={C.CONTINUE} auto />}
    >
      Sign in with <Wrap>{invite.email}</Wrap> and your new password to join.
    </InviteCard>
  );
}

/** A password was created some other way while this page was open. */
export function HasPasswordCard(props: OpenCardProps): JSX.Element {
  const { invite, titleRef } = props;
  return (
    <InviteCard
      icon="key"
      from={invite.organisationName}
      title={C.HAS_PASSWORD}
      titleRef={titleRef}
      actions={<ToSignIn {...signInOf(props)} label={C.SIGN_IN} />}
    >
      A password was already created for <Wrap>{invite.email}</Wrap>. Sign in with it to join.
    </InviteCard>
  );
}

export interface JoinedCardProps extends CardProps {
  signInPath: string;
}

/** The API says nothing about the person behind a used link, so sign-in starts from scratch. */
export function JoinedCard({ signInPath, titleRef }: JoinedCardProps): JSX.Element {
  return (
    <InviteCard
      icon="checkCircle"
      from={PRODUCT_NAME}
      title={C.JOINED}
      titleRef={titleRef}
      actions={<ToSignIn signInPath={signInPath} returnTo={LEARNER_HOME} label={C.SIGN_IN} />}
    >
      {C.JOINED_NOTE}
    </InviteCard>
  );
}

export function NotValidCard({ titleRef }: CardProps): JSX.Element {
  return (
    <InviteCard icon="alert" from={PRODUCT_NAME} title={C.NOT_VALID} titleRef={titleRef}>
      {C.ASK_ADMIN}
    </InviteCard>
  );
}

export function NotCheckedCard(): JSX.Element {
  return (
    <InviteCard icon="clock" from={PRODUCT_NAME} title={C.NOT_CHECKED} actions={<RetryButton />}>
      {C.TRY_LATER}
    </InviteCard>
  );
}
