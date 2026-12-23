'use client';

import { ORG_UNIT_NAME_MAX, OrgUnitName } from '@open-lms/contracts';
import { TextField } from '@open-lms/maker-ui';
import { useRef, useState, type JSX } from 'react';
import { nameError } from '../_copy/changes';

export interface NameInput {
  name: string;
  /** Checks the name by the contract's rule and shows what is wrong with it, at the field. */
  check: () => boolean;
  field: JSX.Element;
}

/** The name field of a unit, checked when the change is sent. */
export function useName(start: string): NameInput {
  const [name, setName] = useState(start);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const check = (): boolean => {
    const ok = OrgUnitName.safeParse(name).success;
    setError(ok ? undefined : nameError(name));
    if (!ok) {
      input.current?.focus();
    }
    return ok;
  };
  const field = (
    <TextField
      ref={input}
      label="Name"
      value={name}
      maxLength={ORG_UNIT_NAME_MAX}
      error={error}
      onChange={(event) => setName(event.target.value)}
    />
  );
  return { name, check, field };
}
