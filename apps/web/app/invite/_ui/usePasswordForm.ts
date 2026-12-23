import { useRef, useState, type FormEvent, type RefObject } from 'react';
import type { PasswordResult } from '../_actions/create-password';
import {
  errorsOf,
  outcomeOf,
  type Ending,
  type FieldErrors,
  type FormProblem,
  type Outcome,
} from '../_state/password-messages';
import {
  firstInvalid,
  problemsOf,
  type PasswordFieldName,
  type Typed,
} from '../_state/password-rules';

/** Sends the password to this app's own server, which is the only thing that talks to the API. */
export type CreatePassword = (password: string) => Promise<PasswordResult>;

export interface PasswordFormOptions {
  createPassword: CreatePassword;
  /** The form is done with: the password was created, or cannot be created through this link. */
  onEnd: (ending: Ending) => void;
}

export type PasswordInputs = Record<PasswordFieldName, RefObject<HTMLInputElement | null>>;

export interface PasswordForm {
  typed: Typed;
  errors: FieldErrors;
  /** A problem that is not about one field. */
  problem: FormProblem | null;
  sending: boolean;
  inputs: PasswordInputs;
  type: (field: PasswordFieldName, value: string) => void;
  submit: (event: FormEvent) => void;
}

const EMPTY: Typed = { password: '', confirm: '' };

// A call that throws never reached the server, or its answer was lost on the way back.
async function ask(createPassword: CreatePassword, password: string): Promise<Outcome> {
  try {
    return outcomeOf(await createPassword(password));
  } catch {
    return { kind: 'problem', problem: 'unavailable' };
  }
}

interface Said {
  errors: FieldErrors;
  problem: FormProblem | null;
  /** Puts a line under each field named, takes the others away, and moves the focus. */
  say: (errors: FieldErrors, focus?: PasswordFieldName) => void;
  setProblem: (problem: FormProblem) => void;
  forget: (field: PasswordFieldName) => void;
}

/** What the form says is wrong: under a field, or above the button when it is no field's fault. */
function useSaid(inputs: PasswordInputs): Said {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const say = (next: FieldErrors, focus?: PasswordFieldName): void => {
    setProblem(null);
    setErrors(next);
    if (focus) {
      inputs[focus].current?.focus();
    }
  };
  const forget = (field: PasswordFieldName): void =>
    setErrors((before) => ({ ...before, [field]: undefined }));
  return { errors, problem, say, setProblem, forget };
}

/** The two fields of a first password: what is typed, what is wrong, and the one send at a time. */
export function usePasswordForm({ createPassword, onEnd }: PasswordFormOptions): PasswordForm {
  const inputs: PasswordInputs = { password: useRef(null), confirm: useRef(null) };
  const said = useSaid(inputs);
  const busy = useRef(false);
  const [typed, setTyped] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  const send = async (): Promise<void> => {
    busy.current = true;
    setSending(true);
    const outcome = await ask(createPassword, typed.password);
    if (outcome.kind === 'ended') {
      onEnd(outcome.ending);
      return;
    }
    busy.current = false;
    setSending(false);
    if (outcome.kind === 'fields') {
      said.say(outcome.errors, 'password');
    } else {
      said.setProblem(outcome.problem);
    }
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    // A second Enter or click lands before the first render that shows the button as busy.
    if (busy.current) {
      return;
    }
    const problems = problemsOf(typed);
    const invalid = firstInvalid(problems);
    said.say(errorsOf(problems), invalid);
    if (!invalid) {
      void send();
    }
  };
  const type = (field: PasswordFieldName, value: string): void => {
    setTyped((before) => ({ ...before, [field]: value }));
    said.forget(field);
  };
  return { typed, errors: said.errors, problem: said.problem, sending, inputs, type, submit };
}
