'use client';

import { Button, TextField } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import type { PasswordFieldName } from '../_state/password-rules';
import * as C from './copy';
import type { PasswordForm } from './usePasswordForm';

export interface PasswordFieldProps {
  field: PasswordFieldName;
  label: string;
  hint?: string;
  form: PasswordForm;
}

/** One of the two fields, with a button of its own that shows or hides what was typed. */
export function PasswordField({ field, label, hint, form }: PasswordFieldProps): JSX.Element {
  const [shown, setShown] = useState(false);
  const toggle = (
    <Button
      variant="tertiary"
      size="sm"
      aria-label={`${shown ? C.HIDE : C.SHOW} ${C.SHOWN_FIELDS[field]}`}
      onClick={() => setShown((before) => !before)}
    >
      {shown ? C.HIDE : C.SHOW}
    </Button>
  );
  return (
    <TextField
      ref={form.inputs[field]}
      name={field}
      label={label}
      hint={hint}
      type={shown ? 'text' : 'password'}
      value={form.typed[field]}
      error={form.errors[field]}
      suffix={toggle}
      required
      // What is refused is what was sent, so it stays as it is until the answer.
      readOnly={form.sending}
      autoComplete="new-password"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      onChange={(event) => form.type(field, event.target.value)}
    />
  );
}
