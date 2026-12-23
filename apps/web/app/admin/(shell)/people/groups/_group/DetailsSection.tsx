'use client';

import type { Group } from '@open-lms/contracts';
import { PencilIcon, SectionCard } from '@open-lms/maker-ui';
import { useEffect, useRef, useState, type JSX } from 'react';
import { TouchButton } from '../../../../_ui/TouchButton';
import * as S from '../../_person/styles';
import { changeGroupAction } from '../_actions/actions';
import { memberCount } from '../_copy/groups';
import { GroupFields } from '../_form/GroupFields';
import { useGroupForm, type GroupForm } from '../_form/useGroupForm';
import { KeeperBadge } from '../_list/GroupResults';
import { ChangeMessage, problemMessage } from './ChangeMessage';
import { busyElsewhere, type GroupChanges } from './useGroupChanges';

interface EditFormProps {
  group: Group;
  changes: GroupChanges;
  onClose: () => void;
}

/** Only what this form changed, so nobody else's change is undone. */
function editOf(group: Group, body: { name: string; description?: string | null }) {
  const description = body.description ?? null;
  return {
    ...(body.name === group.name ? {} : { name: body.name }),
    ...(description === group.description ? {} : { description }),
  };
}

function useEditForm({ group, changes, onClose }: EditFormProps): GroupForm {
  // The page can be drawn again with someone else's change while this is open.
  const [opened] = useState(group);
  const initial = { name: group.name, description: group.description ?? '' };
  return useGroupForm(initial, async (body) => {
    const edit = editOf(opened, body);
    if (Object.keys(edit).length === 0) {
      onClose();
      return null;
    }
    const result = await changes.run('details', () => changeGroupAction(group.id, edit));
    if (result?.kind === 'saved') {
      changes.say({ place: 'details', tone: 'done', text: 'Saved.' });
      onClose();
      return null;
    }
    const problem = result?.kind === 'refused' ? problemMessage('details', result) : null;
    if (problem?.place === 'page') {
      changes.say(problem);
      return null;
    }
    return result;
  });
}

function EditForm(props: EditFormProps): JSX.Element {
  const { changes, onClose } = props;
  const form = useEditForm(props);
  const saving = changes.pending === 'details';
  return (
    <S.Form onSubmit={form.submit} noValidate aria-label="Edit details">
      <GroupFields form={form} />
      <S.Buttons>
        <TouchButton
          type="submit"
          loading={saving}
          busyLabel="Saving"
          aria-disabled={busyElsewhere(changes, 'details') || undefined}
        >
          Save
        </TouchButton>
        <TouchButton variant="secondary" disabled={saving} onClick={onClose}>
          Cancel
        </TouchButton>
      </S.Buttons>
    </S.Form>
  );
}

function Facts({ group }: { group: Group }): JSX.Element {
  return (
    <S.Facts>
      <S.FactLabel>Name</S.FactLabel>
      <S.FactValue>{group.name}</S.FactValue>
      <S.FactLabel>Description</S.FactLabel>
      <S.FactValue style={{ whiteSpace: 'pre-line' }}>
        {group.description ?? 'No description'}
      </S.FactValue>
      <S.FactLabel>Type</S.FactLabel>
      <S.FactValue>
        <KeeperBadge source={group.source} />
      </S.FactValue>
      <S.FactLabel>People</S.FactLabel>
      <S.FactValue>{memberCount(group.memberCount)}</S.FactValue>
    </S.Facts>
  );
}

export interface DetailsSectionProps {
  group: Group;
  canEdit: boolean;
  changes: GroupChanges;
}

/** What the group is. Editing happens in place, and focus returns to "Edit" when it ends. */
export function DetailsSection({ group, canEdit, changes }: DetailsSectionProps): JSX.Element {
  const [open, setOpen] = useState(false);
  // A sync can take the group over while the form is open; there is then nothing to edit.
  const editing = open && canEdit;
  const edit = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) {
      edit.current?.focus();
    }
    wasEditing.current = editing;
  }, [editing]);
  const start = (): void => {
    changes.say(null);
    setOpen(true);
  };
  const button = (
    <TouchButton
      ref={edit}
      variant="secondary"
      startIcon={<PencilIcon />}
      disabled={changes.pending !== null}
      onClick={start}
    >
      Edit
    </TouchButton>
  );
  return (
    <SectionCard title="Details" actions={canEdit && !editing ? button : undefined}>
      <S.Stack>
        {editing ? (
          <EditForm group={group} changes={changes} onClose={() => setOpen(false)} />
        ) : (
          <Facts group={group} />
        )}
        <ChangeMessage changes={changes} place="details" />
      </S.Stack>
    </SectionCard>
  );
}
