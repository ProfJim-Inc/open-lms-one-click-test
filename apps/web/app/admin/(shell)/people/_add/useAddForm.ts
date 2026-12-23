import { NewPersonBody, PEOPLE_LIMITS } from '@open-lms/contracts';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { addPersonAction } from '../_actions/actions';
import type { AddResult } from '../_actions/change';
import { FIELDS, type Field } from '../_actions/fields';
import { FIELD_COPY, NOT_SENT, REASON_COPY } from '../_copy/reasons';
import { listHref, PEOPLE_PATH } from '../_list/list-state';

const PROBLEMS: Readonly<Record<string, string>> = {
  refused: 'You no longer have permission to add people.',
  unreachable:
    'We did not get a clear answer from the server, so the person may or may not have been added. Search for them before you try again.',
  failed: 'Something went wrong and the person was not added. Try again.',
  not_sent: NOT_SENT,
};

type Errors = Partial<Record<Field, string>>;

// A search holds less than an email can; the start of the address still finds its owner.
export const findHref = (email: string): string =>
  listHref({ q: email.slice(0, PEOPLE_LIMITS.search), status: null, role: null, after: null });
type Sent = AddResult | { kind: 'not_sent' };
type Refused = Exclude<Sent, { kind: 'added' | 'signed_out' }>;

interface FormState {
  errors: Errors;
  /** A problem that is not about one field. */
  problem: string | null;
  /** The email the API said is already used, to offer a search for it. */
  taken: string | null;
}
const CLEAN: FormState = { errors: {}, problem: null, taken: null };

const errorsFor = (fields: readonly string[]): Errors =>
  Object.fromEntries(
    FIELDS.filter((field) => fields.includes(field)).map((f) => [f, FIELD_COPY[f]]),
  );

function stateOf(result: Refused, email: string): FormState {
  if (result.kind === 'invalid') {
    return { ...CLEAN, errors: errorsFor(result.fields) };
  }
  if (result.kind === 'email_taken') {
    return { ...CLEAN, errors: { email: REASON_COPY.email_taken }, taken: email };
  }
  const reference =
    result.kind === 'failed' && result.requestId ? ` Reference: ${result.requestId}` : '';
  return { ...CLEAN, problem: `${PROBLEMS[result.kind] ?? PROBLEMS.failed}${reference}` };
}

async function send(input: { displayName: string; email: string }): Promise<Sent> {
  try {
    return await addPersonAction(input);
  } catch {
    return { kind: 'not_sent' };
  }
}

export interface Inputs {
  displayName: RefObject<HTMLInputElement | null>;
  email: RefObject<HTMLInputElement | null>;
}

/** The typed values as the API takes them, or the fields that are wrong. */
function check(name: string, email: string): { body: NewPersonBody } | { errors: Errors } {
  const checked = NewPersonBody.safeParse({ displayName: name, email });
  return checked.success
    ? { body: checked.data }
    : { errors: errorsFor(checked.error.issues.map((issue) => String(issue.path[0]))) };
}

export function useAddForm(inputs: Inputs) {
  const router = useRouter();
  const busy = useRef(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [state, setState] = useState<FormState>(CLEAN);
  const show = (next: FormState): void => {
    setState(next);
    const [first] = FIELDS.filter((field) => next.errors[field] !== undefined);
    inputs[first ?? 'displayName'].current?.focus();
  };
  const add = async (body: NewPersonBody): Promise<void> => {
    busy.current = true;
    setSending(true);
    setState(CLEAN);
    const result = await send(body);
    if (result.kind === 'added') {
      // Busy until their page is shown, so a second Enter cannot add them twice.
      router.push(`${PEOPLE_PATH}/${result.id}?added=1`);
      return;
    }
    busy.current = false;
    setSending(false);
    if (result.kind === 'signed_out') {
      router.refresh();
    } else {
      show(stateOf(result, body.email));
    }
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const checked = check(name, email);
    if ('errors' in checked) {
      show({ ...CLEAN, errors: checked.errors });
    } else if (!busy.current) {
      // A second Enter or click lands before the first render that shows the button as busy.
      void add(checked.body);
    }
  };
  return { name, setName, email, setEmail, sending, state, submit };
}
