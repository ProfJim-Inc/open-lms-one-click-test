'use client';

import { Button, Checkbox, Dialog, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { CountResult } from '../_actions/assign';
import type { Failure } from '../_actions/outcome';
import { ASSIGN_COPY as C, assignFailed, countFailed, countText } from './assign-copy';
import { AudiencePicker } from './AudiencePicker';
import * as S from './styles';
import { useAssign, type Assign, type OnAssigned } from './useAssign';

const WORTH_RETRYING: ReadonlySet<Failure['kind']> = new Set(['unreachable', 'failed', 'conflict']);

interface CountProps {
  count: CountResult | null;
  onRetry: () => void;
}

/** How many people get the course. Both regions stay in the page, so the answer is read out. */
function Count({ count, onRetry }: CountProps): JSX.Element {
  const failure = count === null || count.kind === 'counted' ? null : count;
  const again =
    failure !== null && WORTH_RETRYING.has(failure.kind) ? (
      <Button size="sm" variant="secondary" onClick={onRetry}>
        {C.retry}
      </Button>
    ) : undefined;
  return (
    <>
      <div role="status">
        {count === null ? <S.Text>{C.counting}</S.Text> : null}
        {count?.kind === 'counted' ? <S.Count>{countText(count)}</S.Count> : null}
      </div>
      <div role="alert">
        {failure === null ? null : (
          <Notice tone="warning" action={again}>
            {countFailed(failure)}
          </Notice>
        )}
      </div>
    </>
  );
}

function Body({ assign }: { assign: Assign }): JSX.Element {
  const { choice, count, failure, saving, choose } = assign;
  return (
    <S.Stack>
      <AudiencePicker
        picked={choice?.audience ?? null}
        disabled={saving}
        onPick={(audience) => choose({ audience, includeBelow: true })}
      />
      {choice?.audience.kind === 'unit' ? (
        <Checkbox
          label={C.below}
          checked={choice.includeBelow}
          disabled={saving}
          onChange={(includeBelow) => choose({ ...choice, includeBelow })}
        />
      ) : null}
      {choice === null ? null : (
        <div>
          <Count count={count} onRetry={() => choose(choice)} />
        </div>
      )}
      {failure === null ? null : (
        <Notice tone="warning" role="alert">
          {assignFailed(failure)}
        </Notice>
      )}
    </S.Stack>
  );
}

export interface AssignDialogProps {
  courseId: string;
  onAssigned: OnAssigned;
  onClose: () => void;
}

/** Asks which group or team gets the course, and says how many people that is before saving. */
export function AssignDialog({ courseId, onAssigned, onClose }: AssignDialogProps): JSX.Element {
  const assign = useAssign(courseId, onAssigned);
  const { count, choice, saving, save, leave } = assign;
  const close = (): void => {
    leave();
    onClose();
  };
  const ready = choice !== null && count?.kind === 'counted';
  return (
    <Dialog
      open
      title={C.heading}
      busy={saving}
      onClose={close}
      actions={
        <>
          <Button variant="tertiary" disabled={saving} onClick={close}>
            {C.cancel}
          </Button>
          <Button
            loading={saving}
            busyLabel={C.saving}
            disabled={!ready}
            onClick={() => void save()}
          >
            {C.save}
          </Button>
        </>
      }
    >
      <Body assign={assign} />
    </Dialog>
  );
}
