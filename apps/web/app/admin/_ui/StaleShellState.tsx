'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type JSX } from 'react';
import { StateCard, type StateCardProps } from './StateCard';
import { requestStateFocus } from './state-focus';

/**
 * A state found by a page while an older shell is still on screen (the person was signed out or
 * turned off after the shell was drawn). It asks the server for the whole frame again, which
 * replaces the old menu with the state's own page. That page takes focus, which would otherwise
 * be lost along with the shell.
 */
export function StaleShellState(props: StateCardProps): JSX.Element {
  const router = useRouter();
  useEffect(() => {
    requestStateFocus();
    router.refresh();
  }, [router]);
  return <StateCard {...props} />;
}
