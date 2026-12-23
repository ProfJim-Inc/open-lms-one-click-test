'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import type { JSX, ReactNode } from 'react';
import { doneCopy, FAILED, NOT_SENT, REASON_COPY, SIGNED_OUT, UNREACHABLE } from '../_copy/reasons';
import { isLeftToDo } from '../_copy/sign-in-code';
import type { PersonAction, Reason } from './rules';
import type { Outcome, PersonChanges } from './usePersonChanges';

/** Where on the page a change was made, so its answer is shown next to it. */
export type Place = 'details' | 'account' | `role:${string}`;

export function placeOf(action: PersonAction): Place {
  if (action.kind === 'edit') {
    return 'details';
  }
  return action.kind === 'deactivate' || action.kind === 'reactivate'
    ? 'account'
    : `role:${action.role}`;
}

// These two are shown on the email field itself.
const ON_THE_FIELD: readonly Reason[] = ['email_taken', 'email_fixed'];

const alert = (text: ReactNode, action?: ReactNode): JSX.Element => (
  <Notice tone="warning" role="alert" action={action}>
    {text}
  </Notice>
);
const status = (text: string): JSX.Element => (
  <Notice tone="info" role="status">
    {text}
  </Notice>
);

function Reload({ hard, onReload }: { hard: boolean; onReload: () => void }): JSX.Element {
  const router = useRouter();
  const reload = (): void => {
    onReload();
    if (hard) {
      window.location.reload();
    } else {
      router.refresh();
    }
  };
  return (
    <Button size="sm" variant="secondary" onClick={reload}>
      Reload
    </Button>
  );
}

function messageOf({ action, result }: Outcome, clear: () => void): JSX.Element | null {
  switch (result.kind) {
    case 'done': {
      const said = doneCopy(action, result.person, result.signInCode);
      return isLeftToDo(result.signInCode) ? alert(said) : status(said);
    }
    case 'refused':
      return ON_THE_FIELD.includes(result.reason) ? null : alert(REASON_COPY[result.reason]);
    case 'unreachable':
      return alert(UNREACHABLE, <Reload hard={false} onReload={clear} />);
    case 'not_sent':
      return alert(NOT_SENT, <Reload hard onReload={clear} />);
    case 'failed':
      return alert(result.requestId ? `${FAILED} Reference: ${result.requestId}` : FAILED);
    case 'signed_out':
      return status(SIGNED_OUT);
    default:
      return null;
  }
}

export interface ActionMessageProps {
  changes: PersonChanges;
  place: Place;
}

/** How the last change made at this place ended. A refusal is announced at once. */
export function ActionMessage({ changes, place }: ActionMessageProps): JSX.Element | null {
  const { outcome, pending, clear } = changes;
  if (pending && placeOf(pending) === place) {
    return status('Saving.');
  }
  return outcome && placeOf(outcome.action) === place ? messageOf(outcome, clear) : null;
}
