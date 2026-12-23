import { PersonChangesBody, type Person } from '@open-lms/contracts';
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { FIELDS, type Field } from '../_actions/fields';
import { FIELD_COPY, REASON_COPY } from '../_copy/reasons';
import type { PersonEdit } from './rules';
import type { PersonChanges, SentResult } from './usePersonChanges';

type Errors = Partial<Record<Field, string>>;

/** Only what differs from the person as shown; null when nothing does. */
export function editOf(person: Person, name: string, email: string): PersonEdit | null {
  const typedName = name.trim();
  const typedEmail = email.trim().toLowerCase();
  const edit: PersonEdit = {
    ...(typedName === (person.displayName ?? '') ? {} : { displayName: typedName }),
    ...(person.hasSignedIn || typedEmail === person.email ? {} : { email: typedEmail }),
  };
  return Object.keys(edit).length > 0 ? edit : null;
}

const errorsFor = (fields: readonly string[]): Errors =>
  Object.fromEntries(
    FIELDS.filter((field) => fields.includes(field)).map((f) => [f, FIELD_COPY[f]]),
  );

/** The field errors the answer to an edit puts on the form; null when it has none. */
function errorsOf(result: SentResult | null): Errors | null {
  if (result?.kind === 'invalid') {
    return errorsFor(result.fields);
  }
  const onEmail =
    result?.kind === 'refused' &&
    (result.reason === 'email_taken' || result.reason === 'email_fixed');
  return onEmail ? { email: REASON_COPY[result.reason] } : null;
}

export interface EditFormProps {
  person: Person;
  changes: PersonChanges;
  onClose: () => void;
}

type Inputs = Record<Field, RefObject<HTMLInputElement | null>>;

/** Moves focus to the first field with an error, once its error is on screen to be read. */
function useFocusFirstError(errors: Errors, inputs: Inputs): void {
  useEffect(() => {
    const [first] = FIELDS.filter((field) => errors[field] !== undefined);
    if (first) {
      inputs[first].current?.focus();
    }
  }, [errors, inputs]);
}

export function useEditForm({ person, changes, onClose }: EditFormProps) {
  const [name, setName] = useState(person.displayName ?? '');
  const [email, setEmail] = useState(person.email);
  const [errors, setErrors] = useState<Errors>({});
  const displayName = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const [inputs] = useState<Inputs>(() => ({ displayName, email: emailInput }));
  useFocusFirstError(errors, inputs);
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const edit = editOf(person, name, email);
    if (edit === null) {
      onClose();
      return;
    }
    const checked = PersonChangesBody.safeParse(edit);
    if (!checked.success) {
      setErrors(errorsFor(checked.error.issues.map((issue) => String(issue.path[0]))));
      return;
    }
    setErrors({});
    const result = await changes.run({ kind: 'edit', changes: edit });
    if (result?.kind === 'done') {
      onClose();
      return;
    }
    if (result?.kind === 'refused' && result.reason === 'email_fixed' && result.person) {
      setEmail(result.person.email);
    }
    setErrors(errorsOf(result) ?? {});
  };
  return { name, setName, email, setEmail, errors, submit, inputs };
}
