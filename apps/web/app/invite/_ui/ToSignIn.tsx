'use client';

import { ArrowRightIcon, Button } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import { ActionForm } from './styles';

export interface ToSignInProps {
  /** Where sign-in lives. Handed in: the module that knows it is for the server only. */
  signInPath: string;
  /** The page to land on afterwards. */
  returnTo: string;
  /** Who is signing in, as a hint for the sign-in page. Left out when it is not known. */
  email?: string;
  label: string;
  /** Goes on by itself once, when there is nothing left to read first. The button stays. */
  auto?: boolean;
}

/**
 * A plain form, so the one button works before any script has loaded, or with none at all. An
 * email goes in the body: servers write addresses to their logs.
 */
export function ToSignIn({ signInPath, returnTo, email, label, auto }: ToSignInProps): JSX.Element {
  const form = useRef<HTMLFormElement>(null);
  const gone = useRef(false);
  useEffect(() => {
    if (auto && !gone.current) {
      gone.current = true;
      form.current?.requestSubmit();
    }
  }, [auto]);
  return (
    <ActionForm ref={form} action={signInPath} method={email === undefined ? 'get' : 'post'}>
      <input type="hidden" name="returnTo" value={returnTo} />
      {email === undefined ? null : <input type="hidden" name="email" value={email} />}
      <Button type="submit" endIcon={<ArrowRightIcon />}>
        {label}
      </Button>
    </ActionForm>
  );
}
