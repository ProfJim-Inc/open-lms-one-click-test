'use client';

import { useEffect, useRef, useState, type ComponentType, type JSX } from 'react';
import type { Ending } from '../_state/password-messages';
import {
  CreatedCard,
  HasPasswordCard,
  InvitedCard,
  JoinedCard,
  NotValidCard,
  type OpenCardProps,
} from './cards';
import * as C from './copy';
import { InviteCard } from './InviteCard';
import { PasswordForm } from './PasswordForm';
import { Wrap } from './styles';
import { usePasswordForm, type CreatePassword as Create } from './usePasswordForm';

// With no account waiting for a password, the page is the one an install without accounts shows.
const AFTER: Readonly<Record<Ending, ComponentType<OpenCardProps>>> = {
  created: CreatedCard,
  has_password: HasPasswordCard,
  no_account: InvitedCard,
  joined: JoinedCard,
  link_gone: NotValidCard,
};

interface EndedProps extends OpenCardProps {
  ending: Ending;
}

/** The card that takes the form's place. The focus was in the form, so it goes to the heading. */
function Ended({ ending, ...card }: EndedProps): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const Card = AFTER[ending];
  return <Card {...card} titleRef={title} />;
}

export interface CreatePasswordProps extends OpenCardProps {
  createPassword: Create;
}

interface AskProps extends CreatePasswordProps {
  onEnd: (ending: Ending) => void;
}

function Ask({ invite, createPassword, onEnd }: AskProps): JSX.Element {
  const form = usePasswordForm({ createPassword, onEnd });
  return (
    <InviteCard
      icon="key"
      from={invite.organisationName}
      title={C.CREATE_TITLE}
      form={<PasswordForm form={form} email={invite.email} />}
    >
      This invite to <Wrap>{invite.organisationName}</Wrap> is for <Wrap>{invite.email}</Wrap>.
      Create a password to sign in with that email address.
    </InviteCard>
  );
}

/** The account made with the invite has no password yet: it is created here, then sign-in follows. */
export function CreatePassword(props: CreatePasswordProps): JSX.Element {
  const [ending, setEnding] = useState<Ending | null>(null);
  return ending === null ? (
    <Ask {...props} onEnd={setEnding} />
  ) : (
    <Ended ending={ending} invite={props.invite} signInPath={props.signInPath} />
  );
}
