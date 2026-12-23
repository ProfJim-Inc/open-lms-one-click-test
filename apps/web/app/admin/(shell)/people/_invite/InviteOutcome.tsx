'use client';

import { Button, ConfirmDialog, Dialog, Notice } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import * as C from '../_copy/invites';
import { nameOf } from '../_copy/people';
import { InviteLink } from './InviteLink';
import * as S from './styles';
import type { InviteActions } from './useInviteActions';

/**
 * How the last resend or cancel ended: read out when it worked, an alert when it did not.
 * Cancelling takes away the control that asked for it, a moment after its dialog gave the focus
 * back to that control. So the focus comes here then, and whenever it is left on nothing.
 */
function Said({ actions }: { actions: InviteActions }): JSX.Element | null {
  const { said } = actions;
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (said !== null && (said.takesFocus || document.activeElement === document.body)) {
      here.current?.focus();
    }
  }, [said]);
  if (said === null) {
    return null;
  }
  const done = said.tone === 'done';
  return (
    <S.Said ref={here} tabIndex={-1}>
      <Notice tone={done ? 'info' : 'warning'} role={done ? 'status' : 'alert'}>
        {said.text}
      </Notice>
    </S.Said>
  );
}

/** The new link, when sending again put no mail out: it is shown once, here. */
function LinkDialog({ actions }: { actions: InviteActions }): JSX.Element | null {
  const { link, closeLink } = actions;
  if (link === null) {
    return null;
  }
  return (
    <Dialog
      open
      onClose={closeLink}
      title={C.LINK_TITLE}
      description={`${C.LINK_BECAUSE[link.because]} ${C.linkAbout(link.email, link.first)}`}
      phone="sheet"
      actions={<Button onClick={closeLink}>{C.DONE}</Button>}
    >
      <InviteLink link={link.link} />
    </Dialog>
  );
}

function CancelDialog({ actions }: { actions: InviteActions }): JSX.Element | null {
  const { person, open } = actions.asked;
  if (person === null) {
    return null;
  }
  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={C.cancelTitle(nameOf(person))}
      message={C.CANCEL_MESSAGE}
      confirmLabel={C.CANCEL_INVITE}
      cancelLabel={C.KEEP_INVITE}
      loading={actions.pending !== null}
      onClose={actions.keep}
      onConfirm={() => void actions.cancel()}
    />
  );
}

/** What resending or cancelling an invite shows: how it ended, a link to copy, the question first. */
export function InviteOutcome({ actions }: { actions: InviteActions }): JSX.Element {
  return (
    <>
      <Said actions={actions} />
      <LinkDialog actions={actions} />
      <CancelDialog actions={actions} />
    </>
  );
}
