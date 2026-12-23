'use client';

import { AlertIcon, Button, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { MEMBER_COPY } from '../_copy/members';
import type { MemberChanges } from '../_unit/useMemberChange';

/** How the last change of who is in the unit ended. A problem is announced at once. */
export function MemberNote({ changes }: { changes: MemberChanges }): JSX.Element | null {
  const { answer, reload } = changes;
  if (answer === null) {
    return null;
  }
  return (
    <Notice
      tone={answer.done ? 'info' : 'warning'}
      role={answer.done ? 'status' : 'alert'}
      icon={answer.done ? undefined : <AlertIcon />}
      action={
        answer.unsure ? (
          <Button size="sm" variant="secondary" onClick={reload}>
            {MEMBER_COPY.reload}
          </Button>
        ) : undefined
      }
    >
      {answer.text}
    </Notice>
  );
}
