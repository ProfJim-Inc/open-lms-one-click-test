'use client';

import { AlertIcon, CopyButton, EmptyState, InlineCode } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { problemCopy, type ListProblem } from '../../../../_list/problem';
import { RetryButton } from '../../../../_ui/StateActions';
import { Reference, ReferenceLabel } from '../../../../_ui/StateCard.styles';
import { COPY_REFERENCE, REFERENCE } from '../_copy/screen';

export interface ProblemProps {
  problem: ListProblem;
  /** What could not be read, in the plural, as "sync tokens". */
  rows: string;
}

/** Why one card's list could not be read, inside that card, with a way to try again. */
export function Problem({ problem, rows }: ProblemProps): JSX.Element {
  const copy = problemCopy(problem, rows);
  const reference = problem.kind === 'error' ? problem.requestId : null;
  return (
    <EmptyState
      icon={<AlertIcon />}
      title={copy.title}
      body={copy.body}
      action={
        <>
          {reference ? (
            <Reference>
              <span>
                <ReferenceLabel>{REFERENCE} </ReferenceLabel>
                <InlineCode size="md">{reference}</InlineCode>
              </span>
              <CopyButton size="sm" text={reference} label={COPY_REFERENCE} />
            </Reference>
          ) : null}
          <RetryButton />
        </>
      }
    />
  );
}
