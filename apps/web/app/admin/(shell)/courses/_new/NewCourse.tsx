'use client';

import { useEffect, useRef, type JSX, type RefObject } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { DetailFields } from '../_form/CourseFields';
import { ContentStep } from './ContentStep';
import * as F from './frame-styles';
import { NEW_COPY as C, STEP_NAME } from './new-copy';
import * as S from './new-styles';
import { PreviewStep, stateOfDraft } from './PreviewStep';
import { NoticedBody } from './RestoredNotice';
import { DETAILS_FORM_ID, StepButtons } from './StepButtons';
import { Steps } from './StepTrail';
import type { Step } from './steps';
import { useDoubleTapGuard } from '../../../_ui/useDoubleTapGuard';
import { useNewCourse, type NewCourseState } from './useNewCourse';
import { useSaveCourse } from './useSaveCourse';

interface CategoryProps {
  /** The categories in use, to choose from. */
  categories?: readonly string[];
}

interface NewCourseProps extends CategoryProps {
  /** Whose course it is, so nobody else gets it back. */
  owner: string;
  hasTools?: boolean;
}

interface TitleProps {
  at: RefObject<HTMLHeadingElement | null>;
}

type DetailsProps = TitleProps & CategoryProps & { course: NewCourseState };

function DetailsStep({ at, course, categories }: DetailsProps): JSX.Element {
  const { values, errors, set, go } = course;
  return (
    <S.FormCard>
      <div>
        <S.Title ref={at} tabIndex={-1}>
          {C.detailsTitle}
        </S.Title>
        <S.Lead>{C.detailsLead}</S.Lead>
      </div>
      <form
        id={DETAILS_FORM_ID}
        noValidate
        aria-label={STEP_NAME.details}
        onSubmit={(event) => {
          event.preventDefault();
          go('content');
        }}
      >
        <S.Fields>
          <DetailFields {...{ values, errors, set, categories }} disabled={false} />
        </S.Fields>
      </form>
    </S.FormCard>
  );
}

/** Moves focus to the new step's heading, so nobody is left on a button that is gone. */
function useFocusOnStep(step: Step): RefObject<HTMLHeadingElement | null> {
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current !== step) {
      shown.current = step;
      title.current?.focus();
    }
  }, [step]);
  return title;
}

/** The later steps have no heading in the design, so theirs is for screen readers only. */
function StepTitle({ at, step }: TitleProps & { step: Step }): JSX.Element {
  return (
    <VisuallyHidden>
      <h1 ref={at} tabIndex={-1}>
        {STEP_NAME[step]}
      </h1>
    </VisuallyHidden>
  );
}

/** A new course in three steps. Nothing is sent before the last one. */
export function NewCourse({ owner, categories, hasTools = false }: NewCourseProps): JSX.Element {
  const course = useNewCourse(owner);
  const { step, values } = course;
  const { draft } = course.edit;
  const saved = useSaveCourse(course);
  const { save, saving, failed } = saved;
  const title = useFocusOnStep(step);
  const guard = useDoubleTapGuard(step);
  // While it is being saved, what was sent stays as it is.
  const go = (next: Step) => {
    if (saving === null) {
      course.go(next);
    }
  };
  return (
    <F.Frame data-step={step} onClickCapture={guard}>
      <F.StepsCell>
        <Steps current={step} onGo={go} />
      </F.StepsCell>
      <NoticedBody course={course} heading={title} saving={saving !== null}>
        {step === 'details' ? (
          <DetailsStep at={title} course={course} categories={categories} />
        ) : (
          <StepTitle at={title} step={step} />
        )}
        {step === 'content' ? <ContentStep {...{ course, saved, hasTools }} /> : null}
        {step === 'preview' ? <PreviewStep {...{ values, draft, failed, go }} /> : null}
      </NoticedBody>
      <StepButtons
        {...course}
        {...{ go, saving, save }}
        canPublish={stateOfDraft(draft) === 'ready'}
      />
    </F.Frame>
  );
}
