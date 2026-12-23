import { ADD_PATH } from '../_list/list-state';

export const STEPS = ['details', 'content', 'preview'] as const;
export type Step = (typeof STEPS)[number];

export const stepOf = (value: string | null | undefined): Step =>
  STEPS.find((step) => step === value) ?? 'details';

/** Each step has its own address, so the browser's Back goes to the step before. */
export const stepPath = (step: Step): string =>
  step === 'details' ? ADD_PATH : `${ADD_PATH}?step=${step}`;
