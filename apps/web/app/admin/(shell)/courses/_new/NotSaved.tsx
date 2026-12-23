'use client';

import { Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink } from '../../../_ui/parts';
import { COURSES_PATH } from '../_list/list-state';
import { mergedText } from '../_modules/content-copy';
import { Alert } from '../_modules/content-styles';
import { useAlertFocus } from '../_modules/useAlertFocus';
import { maybeSaved, NEW_COPY as C, saveFailed } from './new-copy';
import type { SaveProblem } from './useSaveCourse';

function NotSaved({ failed }: { failed: SaveProblem }): JSX.Element {
  if (failed.kind === 'merged') {
    return <Notice tone="warning">{mergedText(failed.clashes)}</Notice>;
  }
  const look = maybeSaved(failed) ? (
    <ActionLink href={COURSES_PATH} target="_blank">
      {C.openCourses}
    </ActionLink>
  ) : undefined;
  return (
    <Notice tone="warning" action={look}>
      {saveFailed(failed)}
    </Notice>
  );
}

/** Why the course was not saved, or what of it was, with a way to look. */
export function SaveAlert({ failed }: { failed: SaveProblem | null }): JSX.Element {
  const alert = useAlertFocus(failed);
  return (
    <Alert role="alert" ref={alert} tabIndex={-1}>
      {failed ? <NotSaved failed={failed} /> : null}
    </Alert>
  );
}
