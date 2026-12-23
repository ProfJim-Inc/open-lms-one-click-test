export const TIME_LIMIT_ACTIONS = [
  'exit,message',
  'exit,no message',
  'continue,message',
  'continue,no message',
] as const;
export type TimeLimitAction = (typeof TIME_LIMIT_ACTIONS)[number];

export const LESSON_STATUSES = [
  'passed',
  'completed',
  'failed',
  'incomplete',
  'browsed',
  'not attempted',
] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

export const EXIT_VALUES = ['time-out', 'suspend', 'logout', ''] as const;
export type ExitValue = (typeof EXIT_VALUES)[number];

export const ENTRY_VALUES = ['ab-initio', 'resume', ''] as const;
export type EntryValue = (typeof ENTRY_VALUES)[number];

export const CREDIT_VALUES = ['credit', 'no-credit'] as const;
export type Credit = (typeof CREDIT_VALUES)[number];

export const LESSON_MODES = ['normal', 'review', 'browse'] as const;
export type LessonMode = (typeof LESSON_MODES)[number];

export const INTERACTION_TYPES = [
  'true-false',
  'choice',
  'fill-in',
  'matching',
  'performance',
  'likert',
  'sequencing',
  'numeric',
] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export const INTERACTION_RESULTS = ['correct', 'wrong', 'unanticipated', 'neutral'] as const;

export function isOneOf<T extends string>(vocabulary: readonly T[], value: string): value is T {
  return (vocabulary as readonly string[]).includes(value);
}
