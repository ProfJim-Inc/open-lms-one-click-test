'use client';

import { Button, ChevronLeftIcon, Notice } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import type { JSX } from 'react';
import type { Course } from '../../../../_api/course-shape';
import { VisuallyHidden } from '../../../_ui/parts';
import { BAR, useArrivalGuard } from '../../../_ui/useDoubleTapGuard';
import { MARK_COPY, STATE_COPY } from '../_copy/courses';
import type { ModulesView } from '../_modules/load';
import * as F from '../_new/frame-styles';
import { NEW_COPY as C, STEP_NAME } from '../_new/new-copy';
import { words } from '../_new/StepButtons';
import { Steps } from '../_new/StepTrail';
import type { Step } from '../_new/steps';
import { canPublish, contentPath, coursePath, editPath, stateOf } from './model';
import { PublishMessage } from './PublishControl';
import { contentsOf, SavedOutline } from './SavedOutline';
import { usePublish } from './usePublish';

export interface PublishScreenProps {
  course: Course;
  content: ModulesView;
  /** Publishing it was just tried, and did not work. */
  failed: boolean;
}

/** Where each step of a saved draft is. What a course from before opens is changed with its details. */
function useSteps(id: string, content: ModulesView, isBusy: boolean) {
  const router = useRouter();
  const edit = editPath(id);
  const canChange = content.kind === 'modules' && content.modules.canChange;
  const path: Readonly<Record<Step, string | null>> = {
    details: edit,
    content: canChange ? contentPath(id) : edit,
    preview: null,
  };
  return (step: Step) => {
    const to = path[step];
    if (to && !isBusy) {
      router.push(to);
    }
  };
}

interface ButtonsProps {
  id: string;
  publishing: ReturnType<typeof usePublish>;
  isReady: boolean;
  onBack: () => void;
}

/** Back, and leaving it a draft or publishing it. */
function PublishButtons({ id, publishing, isReady, onBack }: ButtonsProps): JSX.Element {
  const router = useRouter();
  const button = { size: 'lg', disabled: publishing.busy } as const;
  return (
    <F.Buttons {...{ [BAR]: true }}>
      <F.BackCell>
        <Button {...button} variant="secondary" startIcon={<ChevronLeftIcon />} onClick={onBack}>
          <F.BackWord>{C.back}</F.BackWord>
        </Button>
      </F.BackCell>
      <F.NextCell>
        <Button
          {...button}
          variant={isReady ? 'secondary' : 'primary'}
          onClick={() => router.push(`${coursePath(id)}?added=1`)}
        >
          {words(C.draft)}
        </Button>
        {isReady ? (
          <Button size="lg" loading={publishing.busy} onClick={() => void publishing.change(true)}>
            {words(C.publish)}
          </Button>
        ) : null}
      </F.NextCell>
    </F.Buttons>
  );
}

/** The last step for a course that is saved as a draft: a look at it, and Publish. */
export function PublishScreen({ course, content, failed }: PublishScreenProps): JSX.Element {
  const publishing = usePublish(course.id);
  const guard = useArrivalGuard();
  const go = useSteps(course.id, content, publishing.busy);
  const state = stateOf(course, contentsOf(content));
  const isReady = canPublish(state) && content.kind !== 'problem';
  const isStillFailed = failed && publishing.outcome === null;
  return (
    <F.Frame data-step="preview" onClickCapture={guard}>
      <F.StepsCell>
        <Steps current="preview" onGo={go} />
      </F.StepsCell>
      <F.Body>
        <VisuallyHidden>
          <h1>{STEP_NAME.preview}</h1>
        </VisuallyHidden>
        {isStillFailed ? <Notice tone="warning">{MARK_COPY.kept}</Notice> : null}
        <PublishMessage outcome={publishing.outcome} />
        {isReady ? null : <Notice tone="info">{STATE_COPY[state].meaning}</Notice>}
        <SavedOutline course={course} content={content} heading="h2" />
      </F.Body>
      <PublishButtons {...{ id: course.id, publishing, isReady }} onBack={() => go('content')} />
    </F.Frame>
  );
}
