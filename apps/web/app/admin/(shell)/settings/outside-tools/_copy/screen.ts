import type { LtiField } from '@open-lms/contracts';
import type { OutsideTool } from '../_state/tool';

export const TITLE = 'Tools (LTI 1.3)';
export const LEAD =
  'A coach, a roleplay or another learning tool that runs somewhere else. A course can open it, and it sends back when a learner is done.';
export const LIST_LABEL = 'Outside tools';
export const ROWS = 'outside tools';
export const ADD = 'Add tool';
export const CANCEL = 'Cancel';
export const DONE = 'Done';

export const EMPTY = {
  title: 'No outside tools yet',
  body: 'You need a login address, a launch address and a key from whoever runs the tool.',
} as const;

export const OFF = {
  title: 'Outside tools are switched off on this server',
  body: 'Whoever runs your server can switch them on with the settings LMS_PUBLIC_URL and LTI_KEY_ENCRYPTION_KEY.',
} as const;

export const NOTHING_SHARED =
  'This server sends nothing about people to outside tools, whatever you tick for a tool. Whoever runs your server can change that with the setting CONTEXT_INSTALL_MODE.';

export const MENU = {
  addresses: 'Our addresses',
  edit: 'Edit',
  test: 'Test connection',
  remove: 'Remove',
} as const;
export const MAKE_COURSE = 'Make a course';
export const menuLabel = (name: string): string => `Actions for ${name}`;

export const SAID = {
  changed: 'The tool was changed.',
  removed: 'The tool was removed.',
  added: 'The tool was added.',
} as const;

const KNOWN: Readonly<Record<LtiField, string>> = {
  name: 'name',
  email: 'email address',
  roles: 'role',
};
const ORDER: readonly LtiField[] = ['name', 'email', 'roles'];

/** What a tool is told about a learner, in one line. */
export function toldAbout({ allowedFields }: OutsideTool, sharesPersonData: boolean): string {
  const told = ORDER.filter((field) => allowedFields.includes(field)).map((field) => KNOWN[field]);
  return sharesPersonData && told.length > 0
    ? `Gets the learner's ${told.join(', ')}`
    : 'Is not told who the learner is';
}

export const removeTitle = (name: string): string => `Remove ${name}?`;
export const REMOVE_TEXT =
  'It can no longer send results, and no course can open it. If you add it again, both sides need new addresses. What learners finished is kept.';
export const REMOVE_CONFIRM = 'Remove tool';
