'use client';

import { Button, ChevronLeftIcon, ConfirmDialog } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, type JSX, type ReactNode } from 'react';
import { COURSES_PATH } from '../_list/list-state';
import * as F from './frame-styles';
import { NEW_COPY as C } from './new-copy';
import { BAR } from '../../../_ui/useDoubleTapGuard';
import type { NewCourseState } from './useNewCourse';
import type { Finishing, Saving } from './useSaveCourse';

/** The first step's form, which its button submits from outside it. */
export const DETAILS_FORM_ID = 'new-course-details';

/** A button's words, and shorter ones for where two share a phone's width. */
export const words = ({ full, short }: { full: string; short: string }): ReactNode => (
  <>
    <F.Full>{full}</F.Full>
    <F.Short>{short}</F.Short>
  </>
);

interface FinishProps {
  canPublish: boolean;
  saving: Saving | null;
  save: (how: Finishing) => Promise<void>;
}

function Finish({ canPublish, saving, save }: FinishProps): JSX.Element {
  return (
    <>
      <Button
        size="lg"
        variant={canPublish ? 'secondary' : 'primary'}
        loading={saving === 'draft'}
        disabled={saving === 'publish'}
        onClick={() => void save('draft')}
      >
        {words(C.draft)}
      </Button>
      {canPublish ? (
        <Button
          size="lg"
          loading={saving === 'publish'}
          disabled={saving === 'draft'}
          onClick={() => void save('publish')}
        >
          {words(C.publish)}
        </Button>
      ) : null}
    </>
  );
}

interface Leaving {
  touched: boolean;
  /** Set once the course is in the list, from a save that did not get to its end. */
  courseId: string | null;
  /** Clears what the tab kept of this course. */
  forget: () => void;
}

/** Leaves the new course, after a question when that would lose something. */
function CancelButton({ touched, courseId, forget }: Leaving): JSX.Element {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const leave = () => {
    forget();
    router.push(COURSES_PATH);
  };
  return (
    <>
      <Button size="lg" variant="secondary" onClick={touched ? () => setAsking(true) : leave}>
        {C.cancel}
      </Button>
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={leave}
        title={C.leaveTitle}
        message={courseId === null ? C.leaveBody : C.leaveMadeBody}
        confirmLabel={C.leave}
        cancelLabel={C.stay}
      />
    </>
  );
}

type Moving = Pick<NewCourseState, 'step' | 'go'>;

function BackButton({ step, go, busy }: Moving & { busy: boolean }): JSX.Element {
  return (
    <Button
      size="lg"
      variant="secondary"
      startIcon={<ChevronLeftIcon />}
      disabled={busy}
      onClick={() => go(step === 'preview' ? 'content' : 'details')}
    >
      {step === 'preview' ? <F.BackWord>{C.back}</F.BackWord> : C.back}
    </Button>
  );
}

function NextButton({ step, go }: Moving): JSX.Element {
  return step === 'details' ? (
    <Button key="details" size="lg" type="submit" form={DETAILS_FORM_ID}>
      {C.toContent}
    </Button>
  ) : (
    <Button key="content" size="lg" onClick={() => go('preview')}>
      {C.toPreview}
    </Button>
  );
}

export interface StepButtonsProps extends FinishProps, Moving, Leaving {}

/** Cancel or Back on the left; what comes next on the right. */
export function StepButtons(props: StepButtonsProps): JSX.Element {
  const { step, go, touched, courseId, forget, canPublish, saving, save } = props;
  return (
    <F.Buttons {...{ [BAR]: true }}>
      <F.BackCell>
        {step === 'details' ? (
          <CancelButton {...{ touched, courseId, forget }} />
        ) : (
          <BackButton step={step} go={go} busy={saving !== null} />
        )}
      </F.BackCell>
      <F.NextCell>
        {step === 'preview' ? (
          <Finish canPublish={canPublish} saving={saving} save={save} />
        ) : (
          <NextButton step={step} go={go} />
        )}
      </F.NextCell>
    </F.Buttons>
  );
}
