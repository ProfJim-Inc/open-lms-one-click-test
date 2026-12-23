'use client';

import { AlertIcon, Button, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { problemCopy } from '../_copy/org-tree';
import type { Problem } from '../_data/answer';

interface InlineProblemProps {
  problem: Problem;
  onRetry: () => void;
}

/** Why one list could not be loaded, where the list would be. */
export function InlineProblem({ problem, onRetry }: InlineProblemProps): JSX.Element {
  const { title, body } = problemCopy(problem);
  return (
    <Notice
      role="alert"
      tone="warning"
      icon={<AlertIcon />}
      action={
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      }
    >
      <b>{title}.</b> {body}
    </Notice>
  );
}
