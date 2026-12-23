'use client';

import { Button, Dialog, Notice, TextField } from '@open-lms/maker-ui';
import { useEffect, useId, useRef, type JSX } from 'react';
import * as C from '../_copy/sync';
import { Copyable } from './Copyable';
import * as S from './styles';
import type { Changes } from './useChanges';
import { useTokenForm, type TokenForm } from './useTokenForm';

// The API's limit for a token's name.
const NAME_LENGTH = 200;

export interface CreateTokenDialogProps {
  open: boolean;
  changes: Changes;
  onClose: () => void;
}

function NameStep({ form, formId }: { form: TokenForm; formId: string }): JSX.Element {
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (form.error !== null) {
      name.current?.focus();
    }
  }, [form.error]);
  return (
    <S.Form id={formId} onSubmit={form.submit} noValidate aria-label={C.CREATE.title}>
      <TextField
        ref={name}
        label={C.CREATE.label}
        hint={C.CREATE.hint}
        value={form.label}
        maxLength={NAME_LENGTH}
        autoComplete="off"
        error={form.error ?? undefined}
        onChange={(event) => form.setLabel(event.target.value)}
      />
      {form.problem ? (
        <Notice tone="warning" role="alert">
          {form.problem}
        </Notice>
      ) : null}
    </S.Form>
  );
}

/** The secret, shown this once. The way to copy it takes the focus. */
function SecretStep({ secret }: { secret: string }): JSX.Element {
  const copy = useRef<HTMLButtonElement>(null);
  useEffect(() => copy.current?.focus(), []);
  return (
    <S.Stack>
      <Notice tone="warning" role="alert">
        {C.SECRET.warning}
      </Notice>
      <Copyable label={C.SECRET.label} value={secret} copy={C.SECRET.copy} copyRef={copy} />
    </S.Stack>
  );
}

/** Makes a token, then shows its secret once. The secret is forgotten as the dialog closes. */
export function CreateTokenDialog({ open, changes, onClose }: CreateTokenDialogProps): JSX.Element {
  const formId = useId();
  const form = useTokenForm(changes);
  const finish = (): void => {
    if (form.made) {
      form.forget();
      changes.say({ tone: 'done', text: C.SECRET.made });
    }
    onClose();
  };
  const ask = (
    <>
      <Button variant="tertiary" disabled={changes.pending} onClick={finish}>
        {C.CANCEL}
      </Button>
      <Button type="submit" form={formId} loading={changes.pending} busyLabel={C.CREATE.busy}>
        {C.CREATE.submit}
      </Button>
    </>
  );
  return (
    <Dialog
      open={open}
      // Escape or a press beside the dialog must not lose a secret that is shown only once.
      onClose={(reason) => (form.made && reason !== 'close' ? undefined : finish())}
      title={form.made ? C.SECRET.title : C.CREATE.title}
      description={form.made ? undefined : C.CREATE.lead}
      busy={changes.pending}
      actions={form.made ? <Button onClick={finish}>{C.SECRET.close}</Button> : ask}
    >
      {form.made ? (
        <SecretStep secret={form.secret ?? ''} />
      ) : (
        <NameStep form={form} formId={formId} />
      )}
    </Dialog>
  );
}
