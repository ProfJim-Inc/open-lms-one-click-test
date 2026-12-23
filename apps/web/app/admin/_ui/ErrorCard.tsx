'use client';

import { useEffect, type JSX } from 'react';
import { toSafeReference } from '../../_api/reference';
import { RetryButton } from './StateActions';
import { MessageCard } from './StateCard';
import { ERROR_BODY_WITH_REFERENCE, STATE_COPY } from './state-copy';

export interface ErrorCardProps {
  error: unknown;
  retry: () => void;
}

const digestOf = (error: unknown): string | null =>
  error instanceof Error && 'digest' in error ? toSafeReference(error.digest) : null;

/** An unexpected failure while drawing a page. Shows the server's reference, never the error. */
export function ErrorCard({ error, retry }: ErrorCardProps): JSX.Element {
  useEffect(() => console.error(error), [error]);
  const reference = digestOf(error);
  const copy = STATE_COPY.error;
  return (
    <MessageCard
      icon={copy.icon}
      title={copy.title}
      body={reference ? ERROR_BODY_WITH_REFERENCE : copy.body}
      reference={reference}
      actions={<RetryButton onRetry={retry} />}
    />
  );
}
