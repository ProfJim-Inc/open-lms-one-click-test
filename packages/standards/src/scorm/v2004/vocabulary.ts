// The fixed vocabularies of the SCORM 2004 data model and manifest.

export const COMPLETION_STATUSES = ['completed', 'incomplete', 'not attempted', 'unknown'] as const;
export type CompletionStatus = (typeof COMPLETION_STATUSES)[number];

export const SUCCESS_STATUSES = ['passed', 'failed', 'unknown'] as const;
export type SuccessStatus = (typeof SUCCESS_STATUSES)[number];

export const EXITS = ['time-out', 'suspend', 'logout', 'normal', ''] as const;
export type Exit = (typeof EXITS)[number];

export const ENTRIES = ['ab-initio', 'resume', ''] as const;
export type Entry = (typeof ENTRIES)[number];

export const MODES = ['browse', 'normal', 'review'] as const;
export type Mode = (typeof MODES)[number];

export const CREDITS = ['credit', 'no-credit'] as const;
export type Credit = (typeof CREDITS)[number];

export const TIME_LIMIT_ACTIONS = [
  'exit,message',
  'continue,message',
  'exit,no message',
  'continue,no message',
] as const;
export type TimeLimitAction = (typeof TIME_LIMIT_ACTIONS)[number];

export const INTERACTION_TYPES = [
  'true-false',
  'choice',
  'fill-in',
  'long-fill-in',
  'likert',
  'matching',
  'performance',
  'sequencing',
  'numeric',
  'other',
] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export const INTERACTION_RESULTS = ['correct', 'incorrect', 'unanticipated', 'neutral'] as const;

export const AUDIO_CAPTIONING = ['-1', '0', '1'] as const;

/** The navigation requests a SCO may leave in adl.nav.request. */
export const NAV_REQUESTS = [
  'continue',
  'previous',
  'choice',
  'jump',
  'exit',
  'exitAll',
  'abandon',
  'abandonAll',
  'suspendAll',
  '_none_',
] as const;
export type NavRequestKind = (typeof NAV_REQUESTS)[number];

/** The LMS navigation controls a SCO may ask to have hidden (adlnav:hideLMSUI). */
export const HIDE_LMS_UI = [
  'previous',
  'continue',
  'exit',
  'exitAll',
  'abandon',
  'abandonAll',
  'suspendAll',
] as const;
export type HideLmsUi = (typeof HIDE_LMS_UI)[number];

export function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return (values as readonly string[]).includes(value);
}
