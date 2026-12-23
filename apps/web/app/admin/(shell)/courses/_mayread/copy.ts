/** The two kinds of course that are told anything about a learner. */
export const AI_KINDS = ['coach', 'roleplay'] as const;
export type AiKind = (typeof AI_KINDS)[number];

export const TITLE = 'What it may read';
export const introOf = (kind: AiKind): string =>
  `Choose what this ${kind} may read about a learner. Names and emails are never sent.`;

/** On the course's page: the way to the switches, and why there is nothing to say yet. */
export const CHANGE = 'Change';
export const UNREAD = 'This could not be read. Reload to try again.';

export const MISSING = {
  title: 'No coach or roleplay is at this address',
  body: 'It may have been deleted, or the link may be mistyped.',
  back: 'Back to courses',
} as const;

export const LEARNER_CARD = {
  title: 'About the learner',
  description: 'A change counts from the next time a learner opens it.',
} as const;

export const TOOLS_CARD = {
  title: 'From connected tools',
  description: 'These were allowed earlier. Nothing from connected tools is sent yet.',
} as const;

export const SAVING = 'Saving.';
export const SAVED = 'Saved.';
export const RELOAD = 'Reload';
