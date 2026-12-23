'use client';

import { Button } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import * as C from './copy';
import { PasswordField } from './PasswordField';
import { Action, Fields, FormFoot, Problem } from './styles';
import type { PasswordForm as Form } from './usePasswordForm';

/**
 * The end of the form: a problem that is no field's fault, announced at once with the way to send
 * again, then the one button. On a low screen the message pushes the button down, so both are
 * brought into view.
 */
function Foot({ form }: { form: Form }): JSX.Element {
  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (form.problem) {
      // Not returned: some browsers answer a scroll with a promise, which is no clean-up.
      foot.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [form.problem]);
  const again = (
    <Button type="submit" variant="secondary" size="sm">
      {C.TRY_AGAIN}
    </Button>
  );
  return (
    <FormFoot ref={foot}>
      {form.problem ? (
        <Problem tone="warning" action={again}>
          {/* Only the sentence is the alert: with the button in it, the button's name is read too. */}
          <span role="alert">{C.FORM_PROBLEMS[form.problem]}</span>
        </Problem>
      ) : null}
      <Action>
        <Button type="submit" loading={form.sending} busyLabel={C.CREATING}>
          {C.CREATE}
        </Button>
      </Action>
    </FormFoot>
  );
}

export interface PasswordFormProps {
  form: Form;
  /** Whose password this is. A password manager saves it with the password. */
  email: string;
}

/**
 * The first password, typed twice. It is sent by `form.submit`. A browser that sends the form
 * itself, before the page is ready, posts it: the default would put the password in the address.
 */
export function PasswordForm({ form, email }: PasswordFormProps): JSX.Element {
  // A short password's error is the hint word for word, so it is said once.
  const hint = form.errors.password === C.PASSWORD_HINT ? undefined : C.PASSWORD_HINT;
  return (
    <Fields method="post" onSubmit={form.submit} noValidate aria-label={C.CREATE_TITLE}>
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordField field="password" label={C.PASSWORD} hint={hint} form={form} />
      <PasswordField field="confirm" label={C.CONFIRM} form={form} />
      <Foot form={form} />
    </Fields>
  );
}
