import { ContextField } from '@open-lms/contracts';

export interface FieldCopy {
  label: string;
  /** What is sent, in plain words. */
  sends: string;
}

const AFTER_CONSENT = 'Only after the learner agrees.';

export const FIELD_COPY: Readonly<Record<ContextField, FieldCopy>> = {
  role: { label: 'Job role', sends: 'The name of their job role.' },
  team: { label: 'Teams', sends: 'The names of the teams they are in.' },
  skills: {
    label: 'Skills to work on',
    sends: 'Skills below their target, with the level now and the target.',
  },
  accounts: { label: 'Accounts', sends: AFTER_CONSENT },
  deals: { label: 'Deals', sends: AFTER_CONSENT },
  docs: { label: 'Documents', sends: AFTER_CONSENT },
  tickets: { label: 'Support tickets', sends: AFTER_CONSENT },
};

/**
 * What a launch really sends today. The API also stores the fields that come from connected
 * tools, but no launch fetches those yet. Move a field here once one does.
 */
export const SENT_FIELDS: readonly ContextField[] = ['role', 'team', 'skills'];

/** Fields from connected tools that are already allowed, so they can be seen and turned off. */
export const toolFieldsIn = (allowed: readonly ContextField[]): ContextField[] =>
  ContextField.options.filter((field) => allowed.includes(field) && !SENT_FIELDS.includes(field));

export const NOTHING_SHARED = 'Nothing shared';

/** One line on what may be read, such as "May read: job role, teams". */
export function sharedText(allowed: readonly ContextField[]): string {
  const names = ContextField.options
    .filter((field) => allowed.includes(field))
    .map((field) => FIELD_COPY[field].label.toLowerCase());
  return names.length === 0 ? NOTHING_SHARED : `May read: ${names.join(', ')}`;
}
