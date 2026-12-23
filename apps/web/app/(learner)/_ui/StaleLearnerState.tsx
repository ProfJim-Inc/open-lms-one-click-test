'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type JSX } from 'react';
import { requestStateFocus } from '../../admin/_ui/state-focus';
import { LearnerMessage, type LearnerMessageProps } from './LearnerMessage';

/**
 * A state found by a page while an older learner frame is still on screen (the person was signed
 * out or turned off after it was drawn). It asks the server for the whole frame again, which
 * replaces the old one with the state's own page, and that page takes focus.
 */
export function StaleLearnerState(props: LearnerMessageProps): JSX.Element {
  const router = useRouter();
  useEffect(() => {
    requestStateFocus();
    router.refresh();
  }, [router]);
  return <LearnerMessage {...props} />;
}
