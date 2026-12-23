'use client';

import { Button, Dialog, PlusIcon } from '@open-lms/maker-ui';
import { useId, useState, type JSX } from 'react';
import * as S from '../../_person/styles';
import { NEW_GROUP } from '../_copy/groups';
import { GroupFields } from './GroupFields';
import { useNewGroup } from './useNewGroup';

interface NewGroupDialogProps {
  open: boolean;
  onClose: () => void;
}

function NewGroupDialog({ open, onClose }: NewGroupDialogProps): JSX.Element {
  const formId = useId();
  const { form, sending } = useNewGroup();
  const actions = (
    <>
      <Button variant="tertiary" disabled={sending} onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" form={formId} loading={sending} busyLabel={NEW_GROUP.making}>
        {NEW_GROUP.make}
      </Button>
    </>
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={NEW_GROUP.title}
      description={NEW_GROUP.lead}
      busy={sending}
      initialFocus={form.name}
      actions={actions}
    >
      <S.Form id={formId} onSubmit={form.submit} noValidate aria-label={NEW_GROUP.title}>
        <GroupFields form={form} />
      </S.Form>
    </Dialog>
  );
}

/** The list's way to make a group. The same form has its own page, for a link to it. */
export function NewGroupButton(): JSX.Element {
  const [open, setOpen] = useState(false);
  const [times, setTimes] = useState(0);
  const show = (): void => {
    setTimes((count) => count + 1);
    setOpen(true);
  };
  return (
    <>
      <Button startIcon={<PlusIcon />} onClick={show}>
        {NEW_GROUP.title}
      </Button>
      {/* A new form each time, so nothing typed before is left in it. */}
      <NewGroupDialog key={times} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
