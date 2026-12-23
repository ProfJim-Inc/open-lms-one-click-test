'use client';

import { IconButton, Menu, MoreIcon, type MenuEntry } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as C from '../_copy/invites';
import { nameOf } from '../_copy/people';
import type { InviteActions, Invitee } from './useInviteActions';

/**
 * A first invite for a person who holds none; a new one or an end to it for one who does. While
 * an invite is on its way nothing can be chosen. The button stays in use all the same: disabled,
 * it would drop the keyboard focus to the page, and a dialog that closes could not give it back.
 */
function itemsFor(person: Invitee, actions: InviteActions): MenuEntry[] {
  const disabled = actions.pending !== null;
  const send = (label: string): MenuEntry => ({
    id: 'send',
    label,
    disabled,
    onSelect: () => void actions.resend(person),
  });
  if (!person.invited) {
    return [send(C.SEND_INVITE)];
  }
  const cancel = () => actions.askCancel(person);
  return [
    send(C.RESEND_INVITE),
    { id: 'cancel', label: C.CANCEL_INVITE, danger: true, disabled, onSelect: cancel },
  ];
}

export interface InviteMenuProps {
  person: Invitee;
  actions: InviteActions;
  /** On a phone the button is as tall as a finger needs. */
  touch?: boolean;
}

/** What can be done about the invite of a person who has yet to sign in, from their row. */
export function InviteMenu({ person, actions, touch = false }: InviteMenuProps): JSX.Element {
  const label = C.menuLabel(nameOf(person));
  return (
    <Menu
      label={label}
      renderTrigger={
        touch
          ? (trigger) => (
              <IconButton {...trigger} size="lg" aria-label={label}>
                <MoreIcon size={18} strokeWidth={2.6} />
              </IconButton>
            )
          : undefined
      }
      items={itemsFor(person, actions)}
    />
  );
}
