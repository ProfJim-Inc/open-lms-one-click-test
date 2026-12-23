'use client';

import { ArrowRightIcon, Button, RefreshIcon, SrOnly, type ButtonProps } from '@open-lms/maker-ui';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent, type JSX } from 'react';
import { LEARNER_HOME } from './brand';
import { ActionLink } from './parts';
import type { StateAction } from './state-copy';

export interface AuthPaths {
  /** Where sign-in lives; null draws no sign-in button. */
  signInPath: string | null;
  /** Where sign-out lives; null draws no sign-out button. */
  signOutPath: string | null;
}

function retryStatus(pending: boolean, tried: boolean): string {
  if (pending) {
    return 'Checking again.';
  }
  return tried ? 'That did not work. You can try again.' : '';
}

export function RetryButton({ onRetry }: { onRetry?: () => void }): JSX.Element {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tried, setTried] = useState(false);
  const retry = (): void => {
    setTried(true);
    startTransition(() => (onRetry ? onRetry() : router.refresh()));
  };
  return (
    <>
      <Button loading={pending} startIcon={<RefreshIcon />} onClick={retry}>
        Try again
      </Button>
      <SrOnly role="status">{retryStatus(pending, tried)}</SrOnly>
    </>
  );
}

/** Adds the filters in the address, which only the browser knows, to the page to come back to. */
export function keepQuery(event: FormEvent<HTMLFormElement>): void {
  const field = event.currentTarget.elements.namedItem('returnTo');
  if (field instanceof HTMLInputElement) {
    field.value = window.location.pathname + window.location.search;
  }
}

interface SignInFormProps {
  path: string;
  label?: string;
  button?: Pick<ButtonProps, 'size' | 'variant'>;
}

/** Goes through sign-in and comes back to the page the person is on. */
export function SignInForm({ path, label = 'Sign in', button }: SignInFormProps): JSX.Element {
  const returnTo = usePathname();
  return (
    <form action={path} method="get" onSubmit={keepQuery}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <Button type="submit" {...button}>
        {label}
      </Button>
    </form>
  );
}

/** Comes back to this page: an admin with a new one-time code signs in again right away. */
function SignOutForm({ path }: { path: string }): JSX.Element {
  const returnTo = usePathname();
  return (
    <form action={path} method="post" onSubmit={keepQuery}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <Button type="submit" variant="secondary">
        Sign out
      </Button>
    </form>
  );
}

interface ActionProps extends AuthPaths {
  action: StateAction;
}

/** The steps that can really be taken: sign-in and sign-out only once their routes exist. */
export function availableActions(
  actions: readonly StateAction[],
  { signInPath, signOutPath }: AuthPaths,
): StateAction[] {
  const missing: StateAction[] = [];
  if (signInPath === null) {
    missing.push('sign_in');
  }
  if (signOutPath === null) {
    missing.push('sign_out');
  }
  return actions.filter((action) => !missing.includes(action));
}

/** One next step, as a button or a link. */
export function StateActionButton({
  action,
  signInPath,
  signOutPath,
}: ActionProps): JSX.Element | null {
  if (action === 'retry') {
    return <RetryButton />;
  }
  if (action === 'learning') {
    return (
      <ActionLink href={LEARNER_HOME}>
        Go to my learning
        <ArrowRightIcon />
      </ActionLink>
    );
  }
  if (action === 'sign_in') {
    return signInPath === null ? null : <SignInForm path={signInPath} />;
  }
  return signOutPath === null ? null : <SignOutForm path={signOutPath} />;
}
