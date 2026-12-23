import { type ContentResult } from '@open-lms/db';
import { cmi5 } from '@open-lms/standards';

/** The one AU of a registration, as far as the learner has come. */
export const outcomeOf = (registration: cmi5.Cmi5Registration): cmi5.Cmi5Outcome =>
  cmi5.summariseCmi5Au(registration, registration.aus[0].publisherId);

/** Whether nothing is left to earn, so the content opens to look back at and not to score again. */
export function isEarned(registration: cmi5.Cmi5Registration): boolean {
  const { moveOn, satisfied, completed, success } = outcomeOf(registration);
  return moveOn === 'NotApplicable' ? completed || success === 'passed' : satisfied;
}

/**
 * What the attempt records. An AU whose moveOn is NotApplicable counts as met before it is even
 * opened, so for the LMS it is done once it says so, or once the learner has been through it.
 */
export function resultOf(registration: cmi5.Cmi5Registration): ContentResult {
  const { moveOn, progress, totalTimeSeconds } = outcomeOf(registration);
  const left = moveOn === 'NotApplicable' && registration.session?.phase === 'terminated';
  return { completed: isEarned(registration) || left, progress, totalTimeSeconds };
}
