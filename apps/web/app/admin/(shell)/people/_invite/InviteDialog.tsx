'use client';

import { Button, Dialog, PlusIcon, type DialogCloseReason } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type JSX } from 'react';
import type { SentInvites } from '../_actions/invites';
import * as C from '../_copy/invites';
import { InviteFields } from './InviteFields';
import { InviteResults } from './InviteResults';
import { hasLinks, rowOf, type ResultRow } from './result-rows';
import type { InviteSetup } from './setup';
import * as S from './styles';
import { useInviteForm } from './useInviteForm';

interface InviteDialogProps {
  open: boolean;
  onClose: () => void;
  setup: InviteSetup;
}

interface FormActionsProps {
  formId: string;
  sending: boolean;
  /** What was typed cannot be sent; the field says why. */
  blocked: boolean;
  onClose: () => void;
}

function FormActions({ formId, sending, blocked, onClose }: FormActionsProps): JSX.Element {
  return (
    <>
      <Button variant="tertiary" disabled={sending} onClick={onClose}>
        {C.CANCEL}
      </Button>
      <Button
        type="submit"
        form={formId}
        disabled={blocked}
        loading={sending}
        busyLabel={C.SENDING}
      >
        {C.SEND}
      </Button>
    </>
  );
}

/** The second step: its heading takes focus, and closing it shows the list as it is now. */
function useResultsStep(onClose: () => void) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const [answer, setAnswer] = useState<SentInvites | null>(null);
  const [rows, setRows] = useState<ResultRow[]>([]);
  useEffect(() => {
    if (answer !== null) {
      heading.current?.focus();
    }
  }, [answer]);
  const show = (sent: SentInvites): void => {
    setRows(sent.results.map(rowOf));
    setAnswer(sent);
  };
  const done = (): void => {
    onClose();
    router.refresh();
  };
  return { answer, show, rows, setRows, heading, done };
}

/** Links are shown only once and addresses are kept nowhere: a stray click or key loses neither. */
const closeBy =
  (close: () => void, wouldLose: boolean) =>
  (reason: DialogCloseReason): void => {
    if (reason === 'close' || !wouldLose) {
      close();
    }
  };

/** One dialog, two steps: who to invite, then what happened to each address. */
function InviteDialog({ open, onClose, setup }: InviteDialogProps): JSX.Element {
  const formId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const { answer, show, rows, setRows, heading, done } = useResultsStep(onClose);
  const form = useInviteForm({ field, onSent: show });
  const sent = answer !== null;
  const wouldLose = sent ? hasLinks(rows) : form.text.trim() !== '';
  return (
    <Dialog
      open={open}
      onClose={closeBy(sent ? done : onClose, wouldLose)}
      title={sent ? C.RESULTS_TITLE : C.INVITE_PEOPLE}
      description={!sent && setup.mailReady ? C.INVITE_ABOUT : undefined}
      size="lg"
      dividers
      busy={form.sending}
      actions={
        sent ? (
          <Button onClick={done}>{C.DONE}</Button>
        ) : (
          <FormActions
            formId={formId}
            sending={form.sending}
            blocked={form.check.blocked}
            onClose={onClose}
          />
        )
      }
    >
      {sent ? (
        <InviteResults sent={answer} rows={rows} setRows={setRows} heading={heading} />
      ) : (
        <S.Form id={formId} onSubmit={form.submit} noValidate aria-label={C.INVITE_PEOPLE}>
          <InviteFields form={form} setup={setup} field={field} />
        </S.Form>
      )}
    </Dialog>
  );
}

/** The list's way to bring people in. */
export function InviteButton({ setup }: { setup: InviteSetup }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [times, setTimes] = useState(0);
  const show = (): void => {
    setTimes((count) => count + 1);
    setOpen(true);
  };
  return (
    <>
      <Button startIcon={<PlusIcon />} onClick={show}>
        {C.INVITE_PEOPLE}
      </Button>
      {/* A new dialog each time, so nothing typed or sent before is left in it. */}
      <InviteDialog key={times} open={open} onClose={() => setOpen(false)} setup={setup} />
    </>
  );
}
