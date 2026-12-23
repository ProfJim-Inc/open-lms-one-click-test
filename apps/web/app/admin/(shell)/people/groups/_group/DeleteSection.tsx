'use client';

import type { Group } from '@open-lms/contracts';
import { ConfirmDialog, SectionCard } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, type JSX } from 'react';
import { TouchButton } from '../../../../_ui/TouchButton';
import * as S from '../../_person/styles';
import { deleteGroupAction } from '../_actions/actions';
import { memberCount } from '../_copy/groups';
import { GROUPS_PATH } from '../_list/list-state';
import { ChangeMessage, problemMessage } from './ChangeMessage';
import type { GroupChanges } from './useGroupChanges';

export interface DeleteSectionProps {
  group: Group;
  changes: GroupChanges;
  /** True from the moment the delete is sent: the page may then find no group before it leaves. */
  onLeaving: (leaving: boolean) => void;
}

const inIt = (count: number): string =>
  count === 0
    ? 'Nobody is in it.'
    : `${memberCount(count)} ${count === 1 ? 'is' : 'are'} in it. They stay in your organisation.`;

function useDelete({ group, changes, onLeaving }: DeleteSectionProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const confirm = async (): Promise<void> => {
    onLeaving(true);
    const result = await changes.run('delete', () => deleteGroupAction(group.id));
    if (result?.kind === 'deleted') {
      router.push(`${GROUPS_PATH}?deleted=1`);
      return;
    }
    onLeaving(false);
    setOpen(false);
    if (result?.kind === 'refused') {
      changes.say(problemMessage('delete', result));
    }
  };
  return { open, setOpen, confirm };
}

/** Deletes the group for good, after asking. */
export function DeleteSection(props: DeleteSectionProps): JSX.Element {
  const { group, changes } = props;
  const { open, setOpen, confirm } = useDelete(props);
  return (
    <SectionCard title="Delete group" description="The group goes. The people in it do not.">
      <S.Stack>
        <S.Buttons>
          <TouchButton
            variant="secondary"
            aria-disabled={changes.pending !== null || undefined}
            onClick={() => setOpen(changes.pending === null)}
          >
            Delete group
          </TouchButton>
        </S.Buttons>
        <ChangeMessage changes={changes} place="delete" />
      </S.Stack>
      <ConfirmDialog
        open={open}
        tone="danger"
        title={`Delete ${group.name}?`}
        message={`${inIt(group.memberCount)} The group cannot be brought back.`}
        confirmLabel="Delete group"
        loading={changes.pending === 'delete'}
        onClose={() => setOpen(false)}
        onConfirm={() => void confirm()}
      />
    </SectionCard>
  );
}
