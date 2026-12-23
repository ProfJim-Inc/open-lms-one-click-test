'use client';

import type { Person } from '@open-lms/contracts';
import { RemoteSearchSelect } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { nameOfPerson, usePeopleSearch } from './people-search';

const PICK_PERSON = 'Find a person';
const PICK_PERSON_HINT = 'Type part of a name or email.';
const PICK_FAILED = 'People could not be searched just now. Try again.';

export interface PersonPickerProps {
  label: string;
  picked: Person | null;
  onPick: (person: Person | null) => void;
  /** Why the person picked cannot be used: said at once, and read out with the field. */
  error?: string | null;
}

/** Find one person by part of a name or email. */
export function PersonPicker({ label, picked, onPick, error }: PersonPickerProps): JSX.Element {
  const search = usePeopleSearch();
  return (
    <RemoteSearchSelect
      label={label}
      hint={PICK_PERSON_HINT}
      error={error ? <span role="alert">{error}</span> : undefined}
      placeholder={PICK_PERSON}
      searchLabel={PICK_PERSON}
      value={picked?.id ?? null}
      valueLabel={picked ? nameOfPerson(picked) : undefined}
      loadPage={search.loadPage}
      errorText={() => PICK_FAILED}
      onChange={(id) => onPick(search.found(id) ?? null)}
    />
  );
}
