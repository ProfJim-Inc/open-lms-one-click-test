'use client';

import { PEOPLE_LIMITS, type Person } from '@open-lms/contracts';
import { Lozenge, PencilIcon, SectionCard, TextField } from '@open-lms/maker-ui';
import { useEffect, useRef, useState, type JSX } from 'react';
import { TouchButton } from '../../../_ui/TouchButton';
import { STATUS_COPY } from '../_copy/people';
import { EMAIL_FIXED_HINT } from '../_copy/reasons';
import { ActionMessage } from './ActionMessage';
import * as S from './styles';
import { useEditForm, type EditFormProps } from './useEditForm';
import type { PersonChanges } from './usePersonChanges';

function EditForm(props: EditFormProps): JSX.Element {
  const { person, changes, onClose } = props;
  const form = useEditForm(props);
  const saving = changes.pending?.kind === 'edit';
  const { inputs } = form;
  useEffect(() => inputs.displayName.current?.focus(), [inputs]);
  return (
    <S.Form onSubmit={(event) => void form.submit(event)} noValidate aria-label="Edit details">
      <TextField
        ref={inputs.displayName}
        label="Name"
        value={form.name}
        maxLength={PEOPLE_LIMITS.displayName}
        autoComplete="off"
        error={form.errors.displayName}
        onChange={(event) => form.setName(event.target.value)}
      />
      <TextField
        ref={inputs.email}
        label="Email"
        type="email"
        value={form.email}
        maxLength={PEOPLE_LIMITS.email}
        autoComplete="off"
        readOnly={person.hasSignedIn}
        hint={person.hasSignedIn ? EMAIL_FIXED_HINT : undefined}
        error={form.errors.email}
        onChange={(event) => form.setEmail(event.target.value)}
      />
      <S.Buttons>
        <TouchButton type="submit" loading={saving} busyLabel="Saving">
          Save
        </TouchButton>
        <TouchButton variant="secondary" disabled={saving} onClick={onClose}>
          Cancel
        </TouchButton>
      </S.Buttons>
    </S.Form>
  );
}

function Facts({ person }: { person: Person }): JSX.Element {
  const { label, tone, meaning } = STATUS_COPY[person.status];
  return (
    <S.Facts>
      <S.FactLabel>Name</S.FactLabel>
      <S.FactValue>{person.displayName ?? 'No name yet'}</S.FactValue>
      <S.FactLabel>Email</S.FactLabel>
      <S.FactValue>{person.email}</S.FactValue>
      <S.FactLabel>Status</S.FactLabel>
      <S.FactValue>
        <S.Inline>
          <Lozenge tone={tone}>{label}</Lozenge>
          {meaning}
        </S.Inline>
      </S.FactValue>
    </S.Facts>
  );
}

export interface DetailsSectionProps {
  person: Person;
  canEdit: boolean;
  changes: PersonChanges;
}

/** Who the person is. Editing happens in place, and focus returns to "Edit" when it ends. */
export function DetailsSection({ person, canEdit, changes }: DetailsSectionProps): JSX.Element {
  const [editing, setEditing] = useState(false);
  const edit = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) {
      edit.current?.focus();
    }
    wasEditing.current = editing;
  }, [editing]);
  const button = (
    <TouchButton
      ref={edit}
      variant="secondary"
      startIcon={<PencilIcon />}
      disabled={changes.pending !== null}
      onClick={() => setEditing(true)}
    >
      Edit
    </TouchButton>
  );
  return (
    <SectionCard title="Details" actions={canEdit && !editing ? button : undefined}>
      <S.Stack>
        {editing ? (
          <EditForm person={person} changes={changes} onClose={() => setEditing(false)} />
        ) : (
          <Facts person={person} />
        )}
        <ActionMessage changes={changes} place="details" />
      </S.Stack>
    </SectionCard>
  );
}
