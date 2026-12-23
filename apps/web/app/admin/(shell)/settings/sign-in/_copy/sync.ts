export const TITLE = 'Account sync (SCIM)';
export const LEAD =
  'Your directory adds and removes people for you. Give it the address below and a token.';

export const ADDRESS = {
  label: 'SCIM address',
  copy: 'Copy address',
  unknown:
    'This install has not been told its sync address. It is the public address of the LMS API followed by /scim/v2. Whoever runs your install knows it, and can set SCIM_BASE_URL on the web app to show it here.',
} as const;

export const TOKENS = 'Tokens';
export const LIST_LABEL = 'Sync tokens';
export const ROWS = 'sync tokens';
export const NO_NAME = 'No name';
export const ACTIVE = 'Active';
export const REVOKED = 'Revoked';
export const CREATED = 'Created';
export const LAST_USED = 'Last used';
export const NEVER_USED = 'Never used';

export const EMPTY = {
  title: 'No tokens yet',
  body: 'Create one for your directory. Give each directory a token of its own.',
} as const;

export const CREATE = {
  open: 'Create token',
  title: 'Create a token',
  lead: 'One for each directory that syncs accounts, so each can be revoked on its own.',
  label: 'Name',
  hint: 'Optional. What the token is for, such as the name of your directory.',
  invalid: 'Keep the name to 200 characters, with no hidden ones.',
  submit: 'Create token',
  busy: 'Creating',
} as const;

export const SECRET = {
  title: 'Copy your token now',
  warning:
    'This is the only time the token is shown. You will not see it again, so put it in your directory before you close this.',
  label: 'Token',
  copy: 'Copy token',
  close: 'Done',
  made: 'The token was made.',
} as const;

export const REVOKE = { open: 'Revoke', confirm: 'Revoke token' } as const;
export const CANCEL = 'Cancel';
export const DONE = { revoked: 'The token was revoked.' } as const;

/** A token by the name it was given, or said to have none. */
export const nameOf = (label: string | null): string => label ?? NO_NAME;
export const revokeLabel = (name: string): string => `Revoke the token ${name}`;
export const revokeTitle = (name: string): string => `Revoke the token ${name}?`;
export const REVOKE_TEXT =
  'The directory that uses it is refused from its next request, and people stop being added and removed. A revoked token cannot be brought back.';
