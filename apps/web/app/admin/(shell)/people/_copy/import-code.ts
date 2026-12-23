import type { ImportCodeLeft } from '@open-lms/contracts';

/** What is left to do by hand, in the words used when one role is given: see `sign-in-code.ts`. */
export type StepLeft = ImportCodeLeft['state'];

const WHERE = 'in Keycloak, under Users, Role mapping';

/** Said once for everyone with the same step left, before their names. */
export function stepCopy(state: StepLeft, serverRole: string, count: number): string {
  const one = count === 1;
  if (state === 'check_device') {
    return `One more step is left. ${one ? 'This person signs' : 'These people sign'} in through a school or company, so someone must check their device first: whoever runs sign-in has them set up a one-time code, checks with them that only their own device is listed, and then assigns ${serverRole} to them ${WHERE}.`;
  }
  return `One step may be left: the sign-in server did not confirm that it asks ${one ? 'this person' : 'these people'} for a one-time code. Whoever runs sign-in opens ${one ? 'that account' : 'each account'} ${WHERE}, and assigns ${serverRole} if it is missing. If they sign in through a school or company, their device must be checked first.`;
}

const ASKED = 'If this LMS asks admins for a one-time code,';
const LOST = `The answer that says so was lost. If they had a sign-in account before, it may not ask for a one-time code yet, and their role may not work. Whoever runs sign-in checks their accounts ${WHERE}.`;

/** The answer that names them was lost with the connection. `some` when not every line is known. */
export const stepUnknown = (some: boolean): string =>
  `${ASKED} one step may be left for the people this file makes an admin or auditor. ${LOST}${
    some ? ' This file is long, so there may be more of them than are named here.' : ''
  }`;
/** The same for a long file, when none of the lines that are known gives such a role. */
export const STEP_UNSEEN = `${ASKED} one step may be left for anyone this file makes an admin or auditor. ${LOST}`;

/** On an install where the LMS does not manage the sign-in accounts. */
export const CODE_NOTE = `${ASKED} new admins and auditors need one to use their role. Whoever runs sign-in can turn it on for them.`;

export const moreSteps = (count: number): string =>
  `${count.toLocaleString('en-US')} more ${count === 1 ? 'person has' : 'people have'} a step left. They are not named here, but the Roles page lists everyone with these roles.`;
export const NAMES_LABEL = 'Who this is about';
export const showRest = (count: number): string => `Show ${count.toLocaleString('en-US')} more`;

/** The invite that is due anyway does the rest for these. */
export const noAccountCopy = (count: number, serverRole: string): string =>
  `${count === 1 ? '1 new admin or auditor has' : `${count.toLocaleString('en-US')} new admins and auditors have`} no sign-in account yet. Inviting them from People makes it, and it then asks for a one-time code. Whoever makes the account by hand instead also assigns ${serverRole} to it.`;

export const TOLD_ONCE =
  'These names are shown only here. Save them if someone else does the rest.';
export const GET_STEPS = 'Download these names';
export const STEPS_FILE = 'sign-in-steps-left.csv';
