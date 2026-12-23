'use client';

import { useState, type FormEvent } from 'react';
import { createTokenAction } from '../_actions/actions';
import type { CreateResult } from '../_actions/tokens';
import { reasonText } from '../_copy/reasons';
import { CREATE } from '../_copy/sync';
import type { Changes } from './useChanges';

interface FormState {
  /** What is wrong with the name. */
  error: string | null;
  /** A problem that is not about the name. */
  problem: string | null;
}
const CLEAN: FormState = { error: null, problem: null };

export interface TokenForm extends FormState {
  label: string;
  setLabel: (value: string) => void;
  /** True once a token was made: from then on the dialog is about its secret. */
  made: boolean;
  /** The new token's secret. It is held here only, and only until `forget`. */
  secret: string | null;
  forget: () => void;
  submit: (event: FormEvent) => void;
}

function stateOf(result: Exclude<CreateResult, { kind: 'created' }>): FormState {
  return result.kind === 'invalid'
    ? { error: CREATE.invalid, problem: null }
    : { error: null, problem: reasonText(result.reason, result.requestId) };
}

/** The form that makes a token, and the one place its secret is kept while it is shown. */
export function useTokenForm(changes: Changes): TokenForm {
  const [label, setLabel] = useState('');
  const [state, setState] = useState<FormState>(CLEAN);
  const [made, setMade] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const show = (result: CreateResult | null): void => {
    if (result === null) {
      return;
    }
    if (result.kind === 'created') {
      setSecret(result.token);
      setMade(true);
      return;
    }
    setState(stateOf(result));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setState(CLEAN);
    void changes.run<CreateResult>(() => createTokenAction({ label })).then(show);
  };
  return { label, setLabel, ...state, made, secret, forget: () => setSecret(null), submit };
}
