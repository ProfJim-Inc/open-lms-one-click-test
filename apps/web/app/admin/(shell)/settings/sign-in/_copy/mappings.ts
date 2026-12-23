import type { Role } from '@open-lms/contracts';
import { ROLE_LABELS } from '../../../../_menu/access';

export const TITLE = 'Groups to roles';
export const LEAD =
  'People in a group from your sign-in provider get its role the next time they sign in.';
export const LIST_LABEL = 'Groups that give a role';
export const ROWS = 'group mappings';
/** Read out between a group and its role, where a wide screen shows only two columns. */
export const GIVES = 'gives';
/** In place of the buttons, on a mapping whose role this person could not give themselves. */
export const IT_ADMIN_ONLY = 'Only an IT admin can change this';

export const EMPTY = {
  title: 'No groups are mapped yet',
  body: 'Map a group to give everyone in it a role when they sign in.',
} as const;

export const ADD = {
  open: 'Add a mapping',
  title: 'Add a mapping',
  lead: 'The group is matched exactly as your sign-in provider writes it, capital letters included.',
  submit: 'Add mapping',
  busy: 'Adding',
} as const;

export const CHANGE = {
  open: 'Change role',
  title: 'Change role',
  submit: 'Save role',
  busy: 'Saving',
} as const;

export const REMOVE = { open: 'Remove', confirm: 'Remove mapping' } as const;
export const CANCEL = 'Cancel';

export const FIELDS = {
  groupPath: {
    label: 'Group path',
    hint: 'The full path, for example /LMS-Admins. For a school or company sign-in (SAML): saml:, its alias in Keycloak, a colon and the group, for example saml:work-sso:Admins.',
    invalid:
      'Give the full group path, such as /LMS-Admins, or a SAML group, such as saml:work-sso:Admins.',
  },
  role: { label: 'Role', placeholder: 'Choose a role', invalid: 'Choose a role.' },
} as const;

export const DONE = {
  added: 'The mapping was added.',
  changed: 'The role was changed.',
  removed: 'The mapping was removed.',
} as const;

const OVER_A_TEAM = 'one team';

/** What a mapping gives: the role, and the team it is held over when it is not everyone. */
export function givenText(role: Role, scoped: boolean, unitName: string | null): string {
  return scoped ? `${ROLE_LABELS[role]} over ${unitName ?? OVER_A_TEAM}` : ROLE_LABELS[role];
}

export const changeLabel = (group: string): string => `${CHANGE.open} for ${group}`;
export const removeLabel = (group: string): string => `Remove the mapping for ${group}`;
export const changeLead = (group: string): string =>
  `The role people in ${group} get. The old role is taken away at once, and the new one is given the next time they sign in.`;
export const removeTitle = (group: string): string => `Remove the mapping for ${group}?`;
export const removeText = (role: Role): string =>
  `The ${ROLE_LABELS[role]} role this group gave is taken away at once. People who hold it another way keep it.`;
