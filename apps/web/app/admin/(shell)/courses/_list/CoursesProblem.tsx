'use client';

import { AlertIcon, CopyButton, EmptyState, InlineCode } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink, Card } from '../../../_ui/parts';
import { RetryButton } from '../../../_ui/StateActions';
import { Reference, ReferenceLabel } from '../../../_ui/StateCard.styles';
import { LIST_COPY, problemCopy } from '../_copy/courses';
import { COURSES_PATH } from './list-state';
import type { ListProblem } from './load';

export interface CoursesProblemProps {
  problem: ListProblem;
  /** The list that clearing the search goes back to. */
  base?: string;
}

/** Why the courses, or one course, could not be shown, with the one useful next step. */
export function CoursesProblem({ problem, base = COURSES_PATH }: CoursesProblemProps): JSX.Element {
  const copy = problemCopy(problem);
  const reference = problem.kind === 'error' ? problem.requestId : null;
  return (
    <Card>
      <EmptyState
        icon={<AlertIcon />}
        title={copy.title}
        body={copy.body}
        action={
          <>
            {reference ? (
              <Reference>
                <span>
                  <ReferenceLabel>Reference </ReferenceLabel>
                  <InlineCode size="md">{reference}</InlineCode>
                </span>
                <CopyButton size="sm" text={reference} label="Copy reference" />
              </Reference>
            ) : null}
            {copy.action === 'retry' ? (
              <RetryButton />
            ) : (
              <ActionLink href={base}>{LIST_COPY.clear}</ActionLink>
            )}
          </>
        }
      />
    </Card>
  );
}
