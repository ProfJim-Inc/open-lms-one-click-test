'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useId, useState, type FormEvent, type JSX, type RefObject } from 'react';
import { PageStack } from '../../../../_ui/parts';
import { turnOnAction } from '../_actions/actions';
import { addedText } from './copy';
import { AppFields } from './Fields';
import { Problem } from './Problem';
import type { Source } from './sources';
import { useChange } from './useChange';

interface SetUpProps {
  source: Source;
  returnFocus: RefObject<HTMLElement | null>;
  onDone: (message: string) => void;
  onClose: () => void;
}

const howTo = (name: string): string =>
  `Make an app for your company at ${name}, then enter its details here. The connectors guide in the docs has the steps.`;

function useSetUp(source: Source, onDone: SetUpProps['onDone']) {
  const { id, name, added, savedAt, clientId } = source;
  const [value, setValue] = useState({ clientId: clientId ?? '', clientSecret: '' });
  const { busy, problem, run } = useChange(() =>
    onDone(added ? `${name} is saved.` : addedText(source)),
  );
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(() => turnOnAction(id, savedAt, value));
  };
  return { value, setValue, busy, problem, submit };
}

/** Asks for the company's app. Saving it is what adds the source. */
export function SetUp({ source, returnFocus, onDone, onClose }: SetUpProps): JSX.Element {
  const form = useId();
  const { name, added, returnUrl } = source;
  const { value, setValue, busy, problem, submit } = useSetUp(source, onDone);
  const actions = (
    <>
      <Button variant="secondary" disabled={busy} onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" form={form} loading={busy}>
        {added ? 'Save' : 'Add'}
      </Button>
    </>
  );
  const title = `${added ? 'Edit' : 'Add'} ${name}`;
  const dialog = { onClose, busy, returnFocus, title, description: howTo(name), actions };
  return (
    <Dialog open {...dialog}>
      <form id={form} noValidate autoComplete="off" onSubmit={submit}>
        <PageStack>
          <AppFields returnUrl={returnUrl} value={value} onChange={setValue} disabled={busy} />
          <Problem text={problem} />
        </PageStack>
      </form>
    </Dialog>
  );
}
