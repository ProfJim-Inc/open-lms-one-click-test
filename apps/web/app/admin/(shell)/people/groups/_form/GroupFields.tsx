'use client';

import { GROUP_LIMITS } from '@open-lms/contracts';
import { Notice, TextArea, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { FIELD_COPY } from '../_copy/groups';
import type { GroupForm } from './useGroupForm';

/** The two fields of a group, and a problem that belongs to neither. */
export function GroupFields({ form }: { form: GroupForm }): JSX.Element {
  return (
    <>
      <TextField
        ref={form.name}
        label={FIELD_COPY.name.label}
        value={form.values.name}
        maxLength={GROUP_LIMITS.name}
        autoComplete="off"
        error={form.errors.name}
        onChange={(event) => form.set('name', event.target.value)}
      />
      <TextArea
        ref={form.description}
        label={FIELD_COPY.description.label}
        hint="Optional. Who the group is for."
        rows={3}
        value={form.values.description}
        maxLength={GROUP_LIMITS.description}
        error={form.errors.description}
        onChange={(event) => form.set('description', event.target.value)}
      />
      {form.problem ? (
        <Notice tone="warning" role="alert">
          {form.problem}
        </Notice>
      ) : null}
    </>
  );
}
