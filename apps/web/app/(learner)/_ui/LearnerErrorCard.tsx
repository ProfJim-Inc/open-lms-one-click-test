'use client';

import { useEffect, type JSX } from 'react';
import { toSafeReference } from '../../_api/reference';
import { LearnerMessage } from './LearnerMessage';

export interface LearnerErrorCardProps {
  error: unknown;
  retry: () => void;
}

const digestOf = (error: unknown): string | null =>
  error instanceof Error && 'digest' in error ? toSafeReference(error.digest) : null;

/** An unexpected failure while drawing a page. Shows the server's reference, never the error. */
export function LearnerErrorCard({ error, retry }: LearnerErrorCardProps): JSX.Element {
  useEffect(() => console.error(error), [error]);
  return (
    <LearnerMessage
      kind="error"
      requestId={digestOf(error)}
      onRetry={retry}
      signInPath={null}
      signOutPath={null}
    />
  );
}
