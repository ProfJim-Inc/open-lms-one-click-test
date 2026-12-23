'use client';

import { Button, Dialog, PlusIcon } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { ChoosePeople } from './ChoosePeople';
import { ENROL_COPY as C, enrolLabel, enrolTitle, runningText } from './enrol-copy';
import { EnrolResult } from './EnrolResult';
import { canRetry, type Enrolled } from './rounds';
import * as S from './styles';
import { useEnrolment, type Enrolment } from './useEnrolment';

interface EnrolDialogProps {
  course: { id: string; title: string };
  onClose: () => void;
}

interface ActionsProps extends Pick<EnrolDialogProps, 'onClose'> {
  enrolment: Enrolment;
}

function FinishedActions({
  results,
  enrolment,
  onClose,
}: ActionsProps & { results: readonly Enrolled[] }): JSX.Element {
  return (
    <>
      {results.some(canRetry) ? (
        <Button variant="secondary" onClick={() => void enrolment.retry(results)}>
          {C.retry}
        </Button>
      ) : null}
      <Button onClick={onClose}>{C.close}</Button>
    </>
  );
}

function Actions({ enrolment, onClose }: ActionsProps): JSX.Element {
  const { step, chosen, start } = enrolment;
  if (step.kind === 'finished') {
    return <FinishedActions results={step.results} enrolment={enrolment} onClose={onClose} />;
  }
  const running = step.kind === 'running';
  return (
    <>
      <Button variant="secondary" disabled={running} onClick={onClose}>
        {C.cancel}
      </Button>
      <Button loading={running} disabled={chosen.size === 0} onClick={() => void start()}>
        {enrolLabel(chosen.size)}
      </Button>
    </>
  );
}

function Body({ enrolment }: { enrolment: Enrolment }): JSX.Element {
  const { step, chosen } = enrolment;
  if (step.kind === 'finished') {
    return <EnrolResult results={step.results} chosen={chosen} />;
  }
  return step.kind === 'running' ? (
    <S.Text role="status">{runningText(step.done, step.total)}</S.Text>
  ) : (
    <ChoosePeople enrolment={enrolment} />
  );
}

function EnrolDialog({ course, onClose }: EnrolDialogProps): JSX.Element {
  const enrolment = useEnrolment(course.id);
  const { kind } = enrolment.step;
  return (
    <Dialog
      open
      size="lg"
      dividers
      title={enrolTitle(course.title)}
      description={kind === 'choosing' ? C.intro : undefined}
      busy={kind === 'running'}
      onClose={onClose}
      actions={<Actions enrolment={enrolment} onClose={onClose} />}
    >
      <Body enrolment={enrolment} />
    </Dialog>
  );
}

export interface EnrolPeopleProps extends Pick<EnrolDialogProps, 'course'> {
  startOpen?: boolean;
}

/** The way to enrol people in a course: a button and the dialog it opens, fresh every time. */
export function EnrolPeople({ course, startOpen = false }: EnrolPeopleProps): JSX.Element {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <Button startIcon={<PlusIcon />} onClick={() => setOpen(true)}>
        {C.open}
      </Button>
      {open ? <EnrolDialog course={course} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
