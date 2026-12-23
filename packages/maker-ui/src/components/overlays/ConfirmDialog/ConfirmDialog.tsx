import { useRef } from 'react';
import type { JSX } from 'react';
import { Button } from '../../actions/Button';
import { Dialog } from '../Dialog';
import type { ConfirmDialogProps } from './ConfirmDialog.types';

/** Confirmation on top of Dialog: Cancel plus a confirm verb, danger tone for archive and delete. */
export function ConfirmDialog(props: ConfirmDialogProps): JSX.Element {
  const { tone = 'default', loading = false, cancelLabel = 'Cancel' } = props;
  const cancel = useRef<HTMLButtonElement>(null);
  const accept = useRef<HTMLButtonElement>(null);
  const danger = tone === 'danger';
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={props.title}
      description={props.message}
      size={props.size}
      phone={props.phone ?? (props.children ? 'full' : 'sheet')}
      role="alertdialog"
      busy={loading}
      hideClose
      initialFocus={danger ? cancel : accept}
      actions={
        <>
          <Button ref={cancel} variant="secondary" disabled={loading} onClick={props.onClose}>
            {cancelLabel}
          </Button>
          <Button
            ref={accept}
            variant={danger ? 'danger' : 'primary'}
            loading={loading}
            onClick={props.onConfirm}
          >
            {props.confirmLabel}
          </Button>
        </>
      }
    >
      {props.children}
    </Dialog>
  );
}
