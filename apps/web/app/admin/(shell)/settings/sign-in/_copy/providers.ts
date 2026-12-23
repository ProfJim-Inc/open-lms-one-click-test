export const TITLE = 'Ways to sign in';
export const LEAD = 'What people can choose on your sign-in page right now.';

export const LIST_LABEL = 'Ways to sign in';
export const PASSWORD = 'Email and password';
export const PASSWORD_NOTE = 'An account made for the person, or one from your directory';
export const EMAIL_CODE = 'Emailed code';
export const EMAIL_CODE_NOTE = 'A 6-digit code to the email of an account that has a password here';
export const STRAIGHT = 'Everyone goes straight here, without a sign-in page';
export const shortName = (alias: string): string => `Short name: ${alias}`;

export const UNKNOWN =
  'The list could not be read from the sign-in page. This does not mean sign-in is down: open the LMS in a private window to check.';

export const WHERE =
  "Ways to sign in are added, changed and turned off in this install's identity provider (Keycloak), not in the LMS. Two-step sign-in for admins and how long people stay signed in are set there too.";
export const GUIDE = 'How to add Google, Microsoft Entra or Okta';
export const GUIDE_URL =
  'https://github.com/ProfJim-Inc/open-lms/blob/main/docs/sign-in-providers.md';
export const NEW_TAB = '(opens in a new tab)';
