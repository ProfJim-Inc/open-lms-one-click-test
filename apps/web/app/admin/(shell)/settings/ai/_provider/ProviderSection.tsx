'use client';

import { AiProviderId, type AiProviderSettings, type AiProviderState } from '@open-lms/contracts';
import { Button, ConfirmDialog, Notice, RadioGroup, SectionCard } from '@open-lms/maker-ui';
import { useState, type FormEvent, type JSX } from 'react';
import type { AiProviderAnswer } from './change';
import * as C from './copy';
import { ProviderFields, SavedKeyRow } from './ProviderFields';
import { ProviderLogo } from './ProviderLogo';
import { Form, Named, ProviderCards, Row, Said, Stack } from './styles';
import { useProviderForm, type ProviderForm } from './useProviderForm';

/** Null when the settings could not be read. */
export type AiProviderView = AiProviderSettings | null;

const wentWell = (answer: AiProviderAnswer): boolean =>
  answer.kind === 'saved' || (answer.kind === 'checked' && answer.result === 'ok');

function textOf(answer: AiProviderAnswer, hasKey: boolean): string {
  if (answer.kind === 'checked') {
    return C.CHECKED[answer.result];
  }
  if (answer.kind !== 'saved') {
    return C.FAILURES[answer.kind];
  }
  return hasKey ? 'Saved.' : 'Removed.';
}

/** What is going on, or went well. */
function Status({ form: { answer, doing, shown } }: { form: ProviderForm }): JSX.Element {
  const said = answer && wentWell(answer) ? textOf(answer, shown.key !== null) : '';
  return <Said role="status">{doing === 'check' ? 'Checking.' : said}</Said>;
}

function Problem({ form: { answer } }: { form: ProviderForm }): JSX.Element | null {
  return answer && !wentWell(answer) ? (
    <Notice tone="warning" role="alert">
      {textOf(answer, true)}
    </Notice>
  ) : null;
}

function Actions({ form }: { form: ProviderForm }): JSX.Element {
  const { settings, shown, doing, run } = form;
  const waiting = (what: typeof doing) => ({
    loading: doing === what,
    disabled: doing !== null && doing !== what,
  });
  return (
    <Row>
      <Button type="submit" {...waiting('save')}>
        Save
      </Button>
      <Button variant="secondary" {...waiting('check')} onClick={() => void run('check')}>
        Check key
      </Button>
      {shown.key && settings.inUse !== shown.provider ? (
        <Button variant="secondary" {...waiting('use')} onClick={() => void run('use')}>
          Use this provider
        </Button>
      ) : null}
      <Status form={form} />
    </Row>
  );
}

function RemoveDialog({ form, onClose }: { form: ProviderForm; onClose: () => void }) {
  const { settings, shown, doing, run } = form;
  return (
    <ConfirmDialog
      open
      tone="danger"
      {...C.removeCopy(shown.provider, settings.inUse === shown.provider)}
      confirmLabel="Remove key"
      loading={doing === 'remove'}
      onClose={onClose}
      onConfirm={() => void run('remove').then(onClose)}
    />
  );
}

function Name({ provider }: Pick<AiProviderState, 'provider'>): JSX.Element {
  return (
    <Named>
      <ProviderLogo provider={provider} />
      {C.nameOf(provider)}
    </Named>
  );
}

function ProviderPicker({ form, locked }: { form: ProviderForm; locked: boolean }): JSX.Element {
  const [removing, setRemoving] = useState(false);
  const { settings, shown } = form;
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void form.run('save');
  };
  return (
    <Form onSubmit={submit} noValidate>
      <ProviderCards>
        <RadioGroup
          label={C.PICK}
          value={shown.provider}
          disabled={form.doing !== null}
          options={settings.providers.map((state) => ({
            value: state.provider,
            label: <Name provider={state.provider} />,
            description: C.stateText(state, settings.inUse),
          }))}
          onChange={(value) => form.pick(AiProviderId.parse(value))}
        />
      </ProviderCards>
      <SavedKeyRow form={form} locked={locked} onRemove={() => setRemoving(true)} />
      {locked ? (
        <Status form={form} />
      ) : (
        <>
          <ProviderFields form={form} />
          <Actions form={form} />
        </>
      )}
      <Problem form={form} />
      {removing ? <RemoveDialog form={form} onClose={() => setRemoving(false)} /> : null}
    </Form>
  );
}

function Loaded({ initial }: { initial: AiProviderSettings }): JSX.Element {
  const form = useProviderForm(initial);
  const { status, providers } = form.settings;
  const ready = status === 'ready';
  return (
    <Stack>
      {ready ? null : <Notice tone="warning">{C.NOT_READY[status]}</Notice>}
      {ready || providers.some(({ key }) => key) ? (
        <ProviderPicker form={form} locked={!ready} />
      ) : null}
    </Stack>
  );
}

/** Whose AI the install uses: a provider, its key and its model. */
export function ProviderSection({ view }: { view: AiProviderView }): JSX.Element {
  return (
    <SectionCard title={C.CARD_TITLE}>
      {view ? <Loaded initial={view} /> : <Notice tone="warning">{C.UNREADABLE_LIST}</Notice>}
    </SectionCard>
  );
}
