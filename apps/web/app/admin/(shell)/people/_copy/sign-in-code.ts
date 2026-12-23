import type { Person, SignInCode } from '@open-lms/contracts';

type Who = Pick<Person, 'email'>;

// Not that the role is of no use yet: an install may not ask admins for a code.
const LEFT = 'One more step is left.';

/**
 * What to say about the one-time code after a role that needs one was given: that sign-in asks
 * for it, or what is left to do, for which account and where.
 */
const SAID: Readonly<Record<SignInCode['state'], (person: Who, serverRole: string) => string>> = {
  asked: () =>
    'Sign-in will ask them for a one-time code, and helps them set one up if they have none.',
  check_device: ({ email }, serverRole) =>
    `${LEFT} ${email} signs in through a school or company, so someone must check their device first: ` +
    'whoever runs sign-in has them set up a one-time code, checks with them that only their own ' +
    `device is listed, and then assigns ${serverRole} to them in Keycloak, under Users, Role mapping.`,
  no_account: ({ email }) =>
    `${LEFT} There is no sign-in account for ${email} yet. Once there is one, remove this role and ` +
    'give it again to turn on their one-time code.',
  unconfirmed: ({ email }, serverRole) =>
    `One step may be left: the sign-in server did not confirm that it asks ${email} for a one-time ` +
    'code. Whoever runs sign-in opens that account in Keycloak, under Users, Role mapping, and ' +
    `assigns ${serverRole} if it is missing. If they sign in through a school or company, their ` +
    'device must be checked first.',
};

export const signInCodeCopy = (person: Who, { state, serverRole }: SignInCode): string =>
  SAID[state](person, serverRole);

/** Whether someone still has to do something before the role can be used. */
export const isLeftToDo = (code: SignInCode | undefined): boolean =>
  code !== undefined && code.state !== 'asked';
