import type { ButtonVariant } from '@open-lms/maker-ui';
import type { AssignmentsView } from './load';

/**
 * Where assigning is in the making of the path: not yet while it has no courses, next once it has
 * some and nobody has it, then done.
 */
export type AssignStep = 'wait' | 'next' | 'done';

/** Assign is the main button only while it is the next step. */
export const STEP_VARIANT: Record<AssignStep, ButtonVariant> = {
  wait: 'secondary',
  next: 'primary',
  done: 'secondary',
};

export function assignStepOf(
  hasCourses: boolean,
  view: Exclude<AssignmentsView, { kind: 'missing' }>,
): AssignStep {
  if (view.kind !== 'assigned') {
    return hasCourses ? 'done' : 'wait';
  }
  if (view.assignments.length > 0) {
    return 'done';
  }
  return hasCourses ? 'next' : 'wait';
}
