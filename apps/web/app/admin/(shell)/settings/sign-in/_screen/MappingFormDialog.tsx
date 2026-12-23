'use client';

import type { Role } from '@open-lms/contracts';
import { Button, Dialog, Notice, Select, TextField } from '@open-lms/maker-ui';
import { useId, type JSX } from 'react';
import { ROLE_LABELS } from '../../../../_menu/access';
import { describeRole } from '../../../people/_copy/roles';
import * as C from '../_copy/mappings';
import type { MappingRow } from '../_state/load';
import * as S from './styles';
import type { Changes } from './useChanges';
import { useMappingForm, type MappingForm } from './useMappingForm';

// The contract's limit for a group path.
const PATH_LENGTH = 512;

export interface MappingFormDialogProps {
  open: boolean;
  /** The mapping whose role is changed; null to add one. */
  row: MappingRow | null;
  /** The roles this person may give. */
  roles: readonly Role[];
  changes: Changes;
  onClose: () => void;
}

interface FieldsProps {
  form: MappingForm;
  roles: readonly Role[];
  /** The group is not asked for when only the role is changed. */
  withGroup: boolean;
}

function Fields({ form, roles, withGroup }: FieldsProps): JSX.Element {
  const options = roles.map((role) => ({
    value: role,
    label: ROLE_LABELS[role],
    description: describeRole(role),
  }));
  return (
    <>
      {withGroup ? (
        <TextField
          id={form.ids.groupPath}
          label={C.FIELDS.groupPath.label}
          hint={C.FIELDS.groupPath.hint}
          value={form.groupPath}
          maxLength={PATH_LENGTH}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          error={form.errors.groupPath}
          onChange={(event) => form.setGroupPath(event.target.value)}
        />
      ) : null}
      <Select
        id={form.ids.role}
        label={C.FIELDS.role.label}
        placeholder={C.FIELDS.role.placeholder}
        options={options}
        value={form.role}
        error={form.errors.role}
        onChange={(value) => form.setRole(value as Role)}
      />
      {form.problem ? (
        <Notice tone="warning" role="alert">
          {form.problem}
        </Notice>
      ) : null}
    </>
  );
}

/** Adds a mapping, or changes the role of one: the same fields, less the group. */
export function MappingFormDialog(props: MappingFormDialogProps): JSX.Element {
  const { open, row, roles, changes, onClose } = props;
  const formId = useId();
  const form = useMappingForm({ row, changes, onDone: onClose });
  const copy = row ? C.CHANGE : C.ADD;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={copy.title}
      description={row ? C.changeLead(row.groupPath) : C.ADD.lead}
      busy={changes.pending}
      actions={
        <>
          <Button variant="tertiary" disabled={changes.pending} onClick={onClose}>
            {C.CANCEL}
          </Button>
          <Button type="submit" form={formId} loading={changes.pending} busyLabel={copy.busy}>
            {copy.submit}
          </Button>
        </>
      }
    >
      <S.Form id={formId} onSubmit={form.submit} noValidate aria-label={copy.title}>
        <Fields form={form} roles={roles} withGroup={row === null} />
      </S.Form>
    </Dialog>
  );
}
