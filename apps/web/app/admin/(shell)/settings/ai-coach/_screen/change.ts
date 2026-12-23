import 'server-only';
import { AiCoachBody, PictureBody, type AiCoach } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import type { ApiResult } from '../../../../../_api/admin-call';
import {
  coachViewOf,
  removeAiCoachPicture,
  saveAiCoach,
  saveAiCoachPicture,
  type AiCoachView,
} from '../../../../../_api/ai-coach';
import { isOwnSite } from '../../../../../(learner)/_home/coach';
import { failureKindOf, type ChangeFailure } from '../../../brand/_screen/change';

export type AiCoachResult =
  /** `coach` is how it is now. */
  { kind: 'done'; coach: AiCoachView } | { kind: ChangeFailure };

const INVALID: AiCoachResult = { kind: 'invalid' };

function outcomeOf(answer: ApiResult<AiCoach>): AiCoachResult {
  if (!answer.ok) {
    return { kind: failureKindOf(answer) };
  }
  // Every learner page has the coach on it.
  revalidatePath('/', 'layout');
  return { kind: 'done', coach: coachViewOf(answer.data) };
}

// The inputs are read as untrusted, like any server action's.

/** Switches the coach on or off, and sets its name and link. */
export async function changeCoach(input: unknown): Promise<AiCoachResult> {
  const body = AiCoachBody.safeParse(input);
  // A page of the LMS in the coach's frame could act as the learner.
  if (!body.success || (body.data.url !== null && isOwnSite(body.data.url))) {
    return INVALID;
  }
  return outcomeOf(await saveAiCoach(body.data));
}

/** Sets the picture; null goes back to the one of the install. */
export async function changeCoachPicture(input: unknown): Promise<AiCoachResult> {
  if (input === null) {
    return outcomeOf(await removeAiCoachPicture());
  }
  const body = PictureBody.safeParse(input);
  return body.success ? outcomeOf(await saveAiCoachPicture(body.data)) : INVALID;
}
