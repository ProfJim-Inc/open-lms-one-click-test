'use client';

import type { LtiToolCheck } from '@open-lms/contracts';
import { Button, Dialog, Lozenge, Notice } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { Stack } from '../../sign-in/_screen/styles';
import type { Changes } from '../../sign-in/_screen/useChanges';
import { testToolAction } from '../_actions/actions';
import type { TestResult } from '../_actions/tools';
import * as C from '../_copy/connect';
import { reasonText } from '../_copy/reasons';
import { DONE } from '../_copy/screen';
import type { OutsideTool } from '../_state/tool';
import * as S from './styles';

function FindingLine({ good, text }: C.Finding): JSX.Element {
  return (
    <S.Finding>
      <Lozenge tone={good ? 'success' : 'warning'}>{good ? C.TEST.good : C.TEST.bad}</Lozenge>
      {text}
    </S.Finding>
  );
}

function Findings({ check }: { check: LtiToolCheck }): JSX.Element {
  return (
    <>
      <S.Findings>
        <FindingLine {...C.LOGIN[check.login]} />
        <FindingLine {...C.KEY[check.key]} />
      </S.Findings>
      <S.Soft>{C.TEST.limits}</S.Soft>
    </>
  );
}

export interface TestDialogProps {
  open: boolean;
  tool: OutsideTool;
  changes: Changes;
  onClose: () => void;
}

/** Has the server call the tool's addresses, and says what it found. */
export function TestDialog({ open, tool, changes, onClose }: TestDialogProps): JSX.Element {
  const [result, setResult] = useState<Awaited<ReturnType<typeof run>>>(null);
  const run = () => changes.run<TestResult>(() => testToolAction(tool.id));
  const check = result?.kind === 'tested' ? result.check : null;
  return (
    <Dialog
      open={open}
      phone="sheet"
      title={C.testTitle(tool.name)}
      description={C.TEST.lead}
      busy={changes.pending}
      onClose={onClose}
      actions={
        <>
          <Button variant="tertiary" disabled={changes.pending} onClick={onClose}>
            {DONE}
          </Button>
          <Button
            loading={changes.pending}
            busyLabel={C.TEST.busy}
            onClick={() => void run().then(setResult)}
          >
            {check ? C.TEST.again : C.TEST.submit}
          </Button>
        </>
      }
    >
      <Stack role="status">{check ? <Findings check={check} /> : null}</Stack>
      {result?.kind === 'refused' ? (
        <Notice tone="warning" role="alert">
          {reasonText(result.reason, result.requestId)}
        </Notice>
      ) : null}
    </Dialog>
  );
}
