'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { Refusal } from './change';
import { RELOAD, SAVED, SAVING } from './copy';
import { Said } from './styles';
import type { FieldChange } from './useFieldChange';

function reasonText(refusal: Refusal): string {
  switch (refusal.kind) {
    case 'signed_out':
      return 'Not saved. You were signed out, or your account changed.';
    case 'forbidden':
      return 'Not saved. You may no longer change what is shared. Ask an administrator.';
    case 'unsure':
      return 'We could not tell if this was saved. Reload to see what is shared now.';
    default:
      return refusal.requestId === null
        ? 'Not saved. Try again.'
        : `Not saved. Try again. If it keeps happening, give support this reference: ${refusal.requestId}`;
  }
}

/** How the last change ended: a quiet word when it was saved, a notice when it was not. */
export function ChangeSaid({ changes }: { changes: FieldChange }): JSX.Element {
  const { result, saving, reload } = changes;
  if (result !== null && result.kind !== 'saved') {
    return (
      <Notice
        tone="warning"
        role="alert"
        action={
          result.kind === 'unsure' ? (
            <Button size="sm" variant="secondary" onClick={reload}>
              {RELOAD}
            </Button>
          ) : undefined
        }
      >
        {reasonText(result)}
      </Notice>
    );
  }
  const said = result === null ? '' : SAVED;
  return <Said role="status">{saving ? SAVING : said}</Said>;
}
