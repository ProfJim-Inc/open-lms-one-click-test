'use client';

import { MAX_DUE_DAYS } from '@open-lms/contracts';
import { RadioGroup, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { COPY as C } from './copy';
import type { DueDraft } from './model';

const KINDS = [
  { value: 'none', label: C.none },
  { value: 'fixed', label: C.fixed },
  { value: 'relative', label: C.relative },
] as const;

export interface DueFieldsProps {
  draft: DueDraft;
  /** Marks the field that cannot be saved as it is. */
  wrong: boolean;
  disabled: boolean;
  onChange: (draft: DueDraft) => void;
}

/** When people have to be done: no date, one date for all, or days from when each gets it. */
export function DueFields({ draft, wrong, disabled, onChange }: DueFieldsProps): JSX.Element {
  return (
    <>
      <RadioGroup
        label={C.due}
        options={KINDS}
        value={draft.kind}
        disabled={disabled}
        onChange={(kind) => onChange({ ...draft, kind: kind as DueDraft['kind'] })}
      />
      {draft.kind === 'fixed' ? (
        <TextField
          type="date"
          label={C.date}
          value={draft.date}
          disabled={disabled}
          error={wrong ? C.dateWrong : undefined}
          onChange={(event) => onChange({ ...draft, date: event.target.value })}
        />
      ) : null}
      {draft.kind === 'relative' ? (
        <TextField
          inputMode="numeric"
          label={C.days}
          value={draft.days}
          maxLength={String(MAX_DUE_DAYS).length}
          autoComplete="off"
          disabled={disabled}
          error={wrong ? C.daysWrong : undefined}
          onChange={(event) => onChange({ ...draft, days: event.target.value })}
        />
      ) : null}
    </>
  );
}
