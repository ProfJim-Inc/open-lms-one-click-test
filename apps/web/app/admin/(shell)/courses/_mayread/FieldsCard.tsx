'use client';

import type { ContextField } from '@open-lms/contracts';
import { SectionCard, Switch } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { FIELD_COPY } from './fields';
import { Fields } from './styles';
import type { FieldChange } from './useFieldChange';

export interface FieldsCardProps {
  title: string;
  description: string;
  fields: readonly ContextField[];
  changes: FieldChange;
}

/** A switch for each kind of data. Off is the start: nothing is shared until one is on. */
export function FieldsCard(props: FieldsCardProps): JSX.Element {
  const { title, description, fields, changes } = props;
  return (
    <SectionCard title={title} description={description}>
      <Fields>
        {fields.map((field) => (
          <Switch
            key={field}
            label={FIELD_COPY[field].label}
            description={FIELD_COPY[field].sends}
            checked={changes.isAllowed(field)}
            // Not `disabled`, which would drop the keyboard focus from the switch just used.
            aria-disabled={changes.saving || undefined}
            onChange={(allow) => void changes.change(field, allow)}
          />
        ))}
      </Fields>
    </SectionCard>
  );
}
