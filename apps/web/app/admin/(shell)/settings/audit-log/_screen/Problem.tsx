'use client';

import { AlertIcon, Button, EmptyState } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { Card } from '../../../../_ui/parts';
import * as C from '../_copy/screen';
import { AUDIT_PATH } from '../_state/address';
import type { AuditProblem } from '../_state/load';

export interface ProblemProps {
  problem: AuditProblem;
  /** Asks again for the last seven days only, with the other filters kept. */
  onLastWeek: () => void;
  /** The search that was stopped already looked at no more than that. */
  short: boolean;
}

/** Why the log could not be shown, with the one useful next step. */
export function Problem({ problem, onLastWeek, short }: ProblemProps): JSX.Element {
  if (problem.kind !== 'too_broad') {
    return <ProblemCard problem={problem} rows="audit records" clearHref={AUDIT_PATH} />;
  }
  return (
    <Card>
      <EmptyState
        icon={<AlertIcon />}
        title={C.TOO_BROAD}
        body={short ? C.TOO_BROAD_SHORT : C.TOO_BROAD_LONG}
        action={short ? undefined : <Button onClick={onLastWeek}>{C.LAST_WEEK}</Button>}
      />
    </Card>
  );
}
