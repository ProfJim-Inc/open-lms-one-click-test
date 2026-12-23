'use client';

import { AlertIcon, CopyButton, EmptyState, InlineCode } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink, Card } from '../_ui/parts';
import { RetryButton } from '../_ui/StateActions';
import { Reference, ReferenceLabel } from '../_ui/StateCard.styles';
import { problemCopy, type ListProblem } from './problem';

function ReferenceRow({ value }: { value: string }): JSX.Element {
  return (
    <Reference>
      <span>
        <ReferenceLabel>Reference </ReferenceLabel>
        <InlineCode size="md">{value}</InlineCode>
      </span>
      <CopyButton size="sm" text={value} label="Copy reference" />
    </Reference>
  );
}

export interface ProblemCardProps {
  problem: ListProblem;
  /** What the list holds, in the plural, as "people". */
  rows: string;
  /** The list with no search or filters, for a search the API refused. */
  clearHref: string;
}

/** Why a list, or one of its rows, could not be shown, with the one useful next step. */
export function ProblemCard({ problem, rows, clearHref }: ProblemCardProps): JSX.Element {
  const copy = problemCopy(problem, rows);
  const reference = problem.kind === 'error' ? problem.requestId : null;
  return (
    <Card>
      <EmptyState
        icon={<AlertIcon />}
        title={copy.title}
        body={copy.body}
        action={
          <>
            {reference ? <ReferenceRow value={reference} /> : null}
            {copy.action === 'retry' ? (
              <RetryButton />
            ) : (
              <ActionLink href={clearHref}>Clear search and filters</ActionLink>
            )}
          </>
        }
      />
    </Card>
  );
}
