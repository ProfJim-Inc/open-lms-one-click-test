'use client';

import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from '@open-lms/contracts';
import { Button, Dialog, Notice, PlusIcon, TextArea, TextField } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type JSX } from 'react';
import * as F from '../../_form/styles';
import { savePathAction } from '../_actions/actions';
import type { SavePathResult } from '../_actions/paths';
import { PATHS_COPY } from '../_copy/paths';
import { pathFailure } from '../_copy/reasons';
import { pathHref } from '../_list/list-state';

const COPY = {
  lead: `${PATHS_COPY.what} Once it is made, you add courses, then assign it.`,
  name: 'Name',
  nameWrong: 'Give the path a name, on one line.',
  description: 'Description',
  descriptionHint: 'Optional. What people can do once they have finished it.',
  descriptionWrong: 'This description cannot be saved. Take out unusual characters.',
  cancel: 'Cancel',
  make: 'Make path',
  making: 'Making',
  change: 'Edit details',
  save: 'Save changes',
  saving: 'Saving',
  maybeMade:
    'No answer came, so the path may have been made. Look for it in the list before you try again.',
} as const;

export interface PathValues {
  title: string;
  description: string;
}

type Problem = Exclude<SavePathResult, { kind: 'saved' }>;
const NO_ANSWER = { kind: 'unreachable' } as const;

function usePathForm(id: string | null, initial: PathValues, onSaved: (id: string) => void) {
  const [values, setValues] = useState(initial);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (problem?.kind === 'invalid') {
      name.current?.focus();
    }
  }, [problem]);
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    // A second Enter lands before the first render that shows the button as busy.
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setProblem(null);
    const result = await savePathAction(id, values).catch(() => NO_ANSWER);
    if (result.kind === 'saved') {
      onSaved(result.id);
      return;
    }
    sending.current = false;
    setSaving(false);
    setProblem(result);
  };
  const set = (change: Partial<PathValues>) => setValues((now) => ({ ...now, ...change }));
  return { values, set, problem, saving, submit, name };
}

type PathForm = ReturnType<typeof usePathForm>;

// Two paths may have the same name, so trying again can make a second one.
const refusal = (problem: Exclude<Problem, { kind: 'invalid' }>, isNew: boolean): string =>
  isNew && problem.kind === 'unreachable' ? COPY.maybeMade : pathFailure(problem);

function Fields({ form, isNew }: { form: PathForm; isNew: boolean }): JSX.Element {
  const { values, set, problem, saving, name } = form;
  const wrong = problem?.kind === 'invalid' ? problem.fields : [];
  return (
    <>
      <TextField
        ref={name}
        label={COPY.name}
        value={values.title}
        maxLength={MAX_TITLE_LENGTH}
        autoComplete="off"
        disabled={saving}
        error={wrong.includes('title') ? COPY.nameWrong : undefined}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextArea
        label={COPY.description}
        hint={COPY.descriptionHint}
        rows={3}
        value={values.description}
        maxLength={MAX_DESCRIPTION_LENGTH}
        disabled={saving}
        error={wrong.includes('description') ? COPY.descriptionWrong : undefined}
        onChange={(event) => set({ description: event.target.value })}
      />
      <div role="alert">
        {problem === null || problem.kind === 'invalid' ? null : (
          <Notice tone="warning">{refusal(problem, isNew)}</Notice>
        )}
      </div>
    </>
  );
}

interface ActionsProps {
  formId: string;
  isNew: boolean;
  saving: boolean;
  onClose: () => void;
}

const Actions = ({ formId, isNew, saving, onClose }: ActionsProps): JSX.Element => (
  <>
    <Button variant="tertiary" disabled={saving} onClick={onClose}>
      {COPY.cancel}
    </Button>
    <Button
      type="submit"
      form={formId}
      loading={saving}
      busyLabel={isNew ? COPY.making : COPY.saving}
    >
      {isNew ? COPY.make : COPY.save}
    </Button>
  </>
);

export interface PathDialogProps {
  /** Null to make a new path. */
  path: ({ id: string } & PathValues) | null;
  onSaved: (id: string) => void;
  onClose: () => void;
}

/** A path's name and what it is for, new or changed. */
export function PathDialog({ path, onSaved, onClose }: PathDialogProps): JSX.Element {
  const formId = useId();
  const { title = '', description = '' } = path ?? {};
  const form = usePathForm(path?.id ?? null, { title, description }, onSaved);
  const { saving, name, submit } = form;
  const isNew = path === null;
  const heading = isNew ? PATHS_COPY.create : COPY.change;
  return (
    <Dialog
      open
      title={heading}
      description={isNew ? COPY.lead : undefined}
      busy={saving}
      initialFocus={name}
      onClose={onClose}
      actions={<Actions formId={formId} isNew={isNew} saving={saving} onClose={onClose} />}
    >
      <F.Form
        id={formId}
        data-in-dialog
        noValidate
        aria-label={heading}
        onSubmit={(event) => void submit(event)}
      >
        <Fields form={form} isNew={isNew} />
      </F.Form>
    </Dialog>
  );
}

/** The list's way to make a path; it opens the path once it is made. */
export function NewPathButton(): JSX.Element {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button startIcon={<PlusIcon />} onClick={() => setOpen(true)}>
        {PATHS_COPY.create}
      </Button>
      {open ? (
        <PathDialog
          path={null}
          onSaved={(id) => router.push(pathHref(id))}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
