import { CompleteSetup, type Setup } from '@open-lms/contracts';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { saveSetup, type SaveResult } from './actions';
import { useSetupDraft, type Draft } from './draft';
import { goTo, screenFrom, STEPS } from './steps';

const FAILED = { kind: 'failed' } as const;

type Problem = Exclude<SaveResult['kind'], 'saved'>;

function useSave() {
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  const submit = async (organisationId: string, body: CompleteSetup) => {
    if (sending.current) {
      return null;
    }
    sending.current = true;
    setBusy(true);
    const result = await saveSetup(organisationId, body).catch(() => FAILED);
    sending.current = false;
    setBusy(false);
    return result;
  };
  return { busy, submit };
}

export function useWizard(organisationId: string, initial: Setup) {
  const { saved, draft, change, accept } = useSetupDraft(organisationId, initial);
  const screen = screenFrom(useSearchParams().getAll('step'), saved);
  const [problem, setProblem] = useState<Problem | null>(null);
  const { busy, submit } = useSave();
  const edit = (next: Draft) => {
    change(next);
    setProblem(problem === 'conflict' ? problem : null);
  };
  const refuseName = () => {
    setProblem('name');
    if (screen !== 'name') {
      goTo('name');
    }
  };
  const finish = async () => {
    setProblem(null);
    const address = window.location.href;
    const result = await submit(organisationId, { ...draft, version: saved.version });
    if (!result) {
      return;
    }
    // The browser Back button still works while a request is in flight.
    const here = window.location.href === address;
    if (result.kind === 'saved') {
      accept(result.setup);
      if (here) {
        goTo('ready');
      }
    } else if (result.kind === 'name' && here) {
      refuseName();
    } else {
      setProblem(result.kind);
    }
  };
  return { screen, saved, draft, edit, busy, problem, refuseName, finish };
}

export type Wizard = ReturnType<typeof useWizard>;

export function advance(wizard: Wizard): void {
  const { screen, draft, busy, problem } = wizard;
  if (busy || screen === 'ready') {
    return;
  }
  if (
    (screen === 'name' || screen === 'content') &&
    !CompleteSetup.shape.name.safeParse(draft.name).success
  ) {
    wizard.refuseName();
    return;
  }
  const next = STEPS[STEPS.indexOf(screen) + 1];
  if (next) {
    goTo(next);
  } else if (problem !== 'conflict') {
    void wizard.finish();
  }
}
