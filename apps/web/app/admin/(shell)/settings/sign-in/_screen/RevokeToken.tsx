'use client';

import { ConfirmDialog } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { ScimToken } from '@open-lms/contracts';
import { revokeTokenAction } from '../_actions/actions';
import * as C from '../_copy/sync';
import { problemOf, type Changes } from './useChanges';

export interface RevokeTokenProps {
  open: boolean;
  /** Null until a token was asked about. */
  token: ScimToken | null;
  changes: Changes;
  onClose: () => void;
}

/** Revokes a token, after saying what stops with it. */
export function RevokeToken(props: RevokeTokenProps): JSX.Element | null {
  const { open, token, changes, onClose } = props;
  if (token === null) {
    return null;
  }
  const confirm = async (): Promise<void> => {
    const result = await changes.run(() => revokeTokenAction(token.id));
    onClose();
    if (result?.kind === 'revoked') {
      changes.say({ tone: 'done', text: C.DONE.revoked });
    } else if (result?.kind === 'refused') {
      changes.say(problemOf(result));
    }
  };
  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={C.revokeTitle(C.nameOf(token.label))}
      message={C.REVOKE_TEXT}
      confirmLabel={C.REVOKE.confirm}
      loading={changes.pending}
      onClose={onClose}
      onConfirm={() => void confirm()}
    />
  );
}
