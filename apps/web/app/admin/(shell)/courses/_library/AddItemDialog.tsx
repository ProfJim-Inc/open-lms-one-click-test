'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useId, type JSX } from 'react';
import { failureText } from '../_copy/reasons';
import { Problem } from '../_form/CourseForm';
import { Form } from '../_form/styles';
import { ITEM_COPY as C, NOT_ADDED } from './copy';
import { ItemFields } from './ItemFields';
import { useAddItem } from './useAddItem';

export interface AddItemDialogProps {
  onAdded: (title: string) => void;
  onClose: () => void;
}

/** Asks what to add to the library: something that exists already, by its address. */
export function AddItemDialog({ onAdded, onClose }: AddItemDialogProps): JSX.Element {
  const formId = useId();
  const { problem, submit, ...form } = useAddItem(onAdded);
  return (
    <Dialog
      open
      title={C.title}
      busy={form.busy}
      onClose={onClose}
      actions={
        <Button
          type="submit"
          form={formId}
          size="lg"
          fullWidth
          loading={form.busy}
          busyLabel={C.adding}
        >
          {C.add}
        </Button>
      }
    >
      <Form
        id={formId}
        noValidate
        data-in-dialog
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <ItemFields {...form} />
        <Problem text={problem ? failureText(problem, NOT_ADDED) : null} />
      </Form>
    </Dialog>
  );
}
