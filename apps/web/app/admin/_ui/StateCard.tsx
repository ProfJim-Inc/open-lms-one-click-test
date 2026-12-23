'use client';

import { CopyButton, InlineCode } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX, type ReactNode } from 'react';
import type { AdminState } from '../_guard/decide';
import type { AdminIconName } from '../_menu/menu';
import { AdminIcon } from './AdminIcon';
import { PRODUCT_NAME } from './brand';
import { availableActions, StateActionButton, type AuthPaths } from './StateActions';
import {
  Reference,
  ReferenceLabel,
  StateActions,
  StateBody,
  StateMain,
  StateProduct,
  StateRoot,
  StateTile,
  StateTitle,
} from './StateCard.styles';
import { ERROR_BODY_WITH_REFERENCE, STATE_COPY } from './state-copy';
import { takeStateFocus } from './state-focus';

export interface MessageCardProps {
  icon: AdminIconName;
  title: string;
  body: string;
  /** A reference support can look up, shown with a copy button. */
  reference?: string | null;
  actions?: ReactNode;
}

function ReferenceRow({ value }: { value: string }): JSX.Element {
  return (
    <Reference>
      <span>
        <ReferenceLabel>Reference </ReferenceLabel>
        <InlineCode size="md">{value}</InlineCode>
      </span>
      <CopyButton size="sm" text={value} label="Copy reference" />
    </Reference>
  );
}

/** The card every admin state is drawn in: tile, product name, the one heading, a line, next steps. */
export function MessageCard(props: MessageCardProps): JSX.Element {
  const { icon, title, body, reference, actions } = props;
  return (
    <StateRoot>
      <StateTile aria-hidden="true">
        <AdminIcon name={icon} size={24} />
      </StateTile>
      <StateProduct>{PRODUCT_NAME} admin</StateProduct>
      <StateTitle>{title}</StateTitle>
      <StateBody>{body}</StateBody>
      {reference ? <ReferenceRow value={reference} /> : null}
      {actions ? <StateActions>{actions}</StateActions> : null}
    </StateRoot>
  );
}

export interface StateCardProps extends AuthPaths {
  state: AdminState;
}

/** Why the admin area cannot be shown, in plain words, with what to do next. */
export function StateCard({ state, signInPath, signOutPath }: StateCardProps): JSX.Element {
  const copy = STATE_COPY[state.kind];
  const paths = { signInPath, signOutPath };
  const actions = availableActions(copy.actions, paths);
  const buttons = actions.map((action) => (
    <StateActionButton key={action} action={action} {...paths} />
  ));
  return (
    <MessageCard
      icon={copy.icon}
      title={copy.title}
      body={state.kind === 'error' && state.requestId ? ERROR_BODY_WITH_REFERENCE : copy.body}
      reference={state.requestId}
      actions={buttons.length > 0 ? buttons : null}
    />
  );
}

/** A state as a whole page, for when there is no shell to draw it in. */
export function StateScreen(props: StateCardProps): JSX.Element {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (takeStateFocus()) {
      main.current?.focus();
    }
  }, []);
  return (
    <StateMain ref={main} tabIndex={-1}>
      <StateCard {...props} />
    </StateMain>
  );
}
