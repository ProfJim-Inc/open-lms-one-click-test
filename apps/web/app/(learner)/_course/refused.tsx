import 'server-only';
import type { ReactNode } from 'react';
import type { ApiFailure } from '../../_api/call';
import { SIGN_IN_PATH, SIGN_OUT_PATH } from '../../_auth/session';
import { learnerFailure } from '../_guard/learner-page';
import { LearnerMessage } from '../_ui/LearnerMessage';
import { courseStateOf } from './read';

export const PATHS = { signInPath: SIGN_IN_PATH, signOutPath: SIGN_OUT_PATH };

/** Why a course, or an item in it, cannot be shown. */
export function courseRefused(failure: ApiFailure): ReactNode {
  const kind = courseStateOf(failure);
  return kind === null ? learnerFailure(failure) : <LearnerMessage kind={kind} {...PATHS} />;
}
