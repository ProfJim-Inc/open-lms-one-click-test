'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useId, type JSX } from 'react';
import { Form } from '../../sign-in/_screen/styles';
import type { Changes } from '../../sign-in/_screen/useChanges';
import { addedTitle, ADDRESSES_LEAD } from '../_copy/connect';
import * as C from '../_copy/form';
import { CANCEL, DONE, SAID } from '../_copy/screen';
import type { OutsideTool } from '../_state/tool';
import { NewAddresses } from './Addresses';
import { ToolFields } from './ToolFields';
import { useToolForm } from './useToolForm';

export interface ToolFormDialogProps {
  open: boolean;
  /** The tool to change; null to add one. */
  tool: OutsideTool | null;
  sharesPersonData: boolean;
  changes: Changes;
  onClose: () => void;
}

interface AskProps {
  formId: string;
  copy: typeof C.ADD | typeof C.EDIT;
  busy: boolean;
  onCancel: () => void;
}

function Ask({ formId, copy, busy, onCancel }: AskProps): JSX.Element {
  return (
    <>
      <Button variant="tertiary" disabled={busy} onClick={onCancel}>
        {CANCEL}
      </Button>
      <Button type="submit" form={formId} loading={busy} busyLabel={copy.busy}>
        {copy.submit}
      </Button>
    </>
  );
}

/** Adds a tool and then shows our addresses for it, or changes one. */
export function ToolFormDialog(props: ToolFormDialogProps): JSX.Element {
  const { open, tool, sharesPersonData, changes, onClose } = props;
  const formId = useId();
  const form = useToolForm({ tool, changes, onChanged: onClose });
  const { added } = form;
  const copy = tool ? C.EDIT : C.ADD;
  const finish = (): void => {
    if (added) {
      changes.say({ tone: 'done', text: SAID.added });
    }
    onClose();
  };
  return (
    <Dialog
      open={open}
      dividers
      title={added ? addedTitle(added.name) : copy.title}
      description={added ? ADDRESSES_LEAD : copy.lead}
      busy={changes.pending}
      // A press beside the dialog must not lose what was typed.
      onClose={(reason) => (reason === 'scrim' && !added ? undefined : finish())}
      actions={
        added ? (
          <Button onClick={finish}>{DONE}</Button>
        ) : (
          <Ask formId={formId} copy={copy} busy={changes.pending} onCancel={onClose} />
        )
      }
    >
      {added ? (
        <NewAddresses tool={added} />
      ) : (
        <Form id={formId} noValidate aria-label={copy.title} onSubmit={form.submit}>
          <ToolFields form={form} tool={tool} sharesPersonData={sharesPersonData} />
        </Form>
      )}
    </Dialog>
  );
}
