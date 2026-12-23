'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useRef, type JSX, type RefObject } from 'react';
import { turnOffAction } from '../_actions/actions';
import { removeText } from './copy';
import { Problem } from './Problem';
import type { Source } from './sources';
import { useChange } from './useChange';

interface RemoveProps {
  source: Source;
  returnFocus: RefObject<HTMLElement | null>;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Says what is lost, then removes the source for everyone. */
export function Remove({ source, returnFocus, onDone, onClose }: RemoveProps): JSX.Element {
  const { id, name, savedAt } = source;
  const cancel = useRef<HTMLButtonElement>(null);
  const { busy, problem, run } = useChange(() => onDone(`${name} is removed.`));
  return (
    <Dialog
      open
      role="alertdialog"
      phone="sheet"
      hideClose
      busy={busy}
      onClose={onClose}
      initialFocus={cancel}
      returnFocus={returnFocus}
      title={`Remove ${name}?`}
      description={removeText(source)}
      actions={
        <>
          <Button ref={cancel} variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={() => void run(() => turnOffAction(id, savedAt))}
          >
            Remove
          </Button>
        </>
      }
    >
      <Problem text={problem} />
    </Dialog>
  );
}
