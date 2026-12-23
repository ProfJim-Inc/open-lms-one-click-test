import type { AdminIconName } from '../_menu/menu';
import type { AdminStateKind } from '../_guard/decide';

export type StateAction = 'sign_in' | 'sign_out' | 'retry' | 'learning';

export interface StateCopy {
  icon: AdminIconName;
  title: string;
  body: string;
  actions: readonly StateAction[];
}

export const STATE_COPY: Readonly<Record<AdminStateKind, StateCopy>> = {
  signed_out: {
    icon: 'person',
    title: 'You are signed out',
    body: 'Sign in to open the admin area.',
    actions: ['sign_in'],
  },
  not_registered: {
    icon: 'person',
    title: 'You are not on the list yet',
    body: 'You signed in, but nobody has added you to this organisation. Ask an administrator to add you, then sign in again.',
    actions: ['sign_out'],
  },
  email_not_verified: {
    icon: 'inbox',
    title: 'Confirm your email address first',
    body: 'Your sign-in worked, but your email address is not confirmed yet. Confirm it with the email from the sign-in page, then try again.',
    actions: ['retry', 'sign_out'],
  },
  deactivated: {
    icon: 'alert',
    title: 'Your account is turned off',
    body: 'An administrator has deactivated your account, so you cannot use the admin area. Ask them to turn it back on if this is a mistake.',
    actions: ['sign_out'],
  },
  no_admin_access: {
    icon: 'shield',
    title: 'You do not have admin access',
    // The first half is for an API that does not say yet when an admin role is held back.
    body: 'Are you an administrator who has just set up a one-time code? Sign out, then sign in again with a new code. Otherwise your account can learn here, and an administrator can give it a role.',
    actions: ['learning', 'sign_out'],
  },
  admin_needs_code: {
    icon: 'shield',
    title: 'Your role needs a one-time code',
    body: 'Have you just set up a one-time code? Sign out, then sign in again with a new code. Otherwise one-time codes are not turned on for your role yet. Ask whoever runs sign-in here to turn them on.',
    actions: ['learning', 'sign_out'],
  },
  school_admin_needs_code: {
    icon: 'shield',
    title: 'Your role needs a one-time code',
    body: 'You signed in through your school or company, so someone has to check your one-time code first. Ask whoever runs sign-in here. They look at your device with you, then turn the code on for your role. If they already have, sign out, then sign in again with a new code.',
    actions: ['learning', 'sign_out'],
  },
  auth_unavailable: {
    icon: 'clock',
    title: 'The sign-in server is not answering',
    body: 'We could not check who you are just now. Nothing is lost. Wait a minute, then try again.',
    actions: ['retry'],
  },
  unreachable: {
    icon: 'clock',
    title: 'We could not reach the server',
    body: 'The admin area could not load. Check your connection, then try again.',
    actions: ['retry'],
  },
  error: {
    icon: 'error',
    title: 'Something went wrong',
    body: 'Try again. If it keeps happening, tell support what you were doing and when.',
    actions: ['retry'],
  },
  not_configured: {
    icon: 'alert',
    title: 'The admin area is not set up yet',
    body: 'This server is missing a setting it needs to reach the rest of the system. Give this reference to whoever runs it: the server log names the setting.',
    actions: [],
  },
};

export const ERROR_BODY_WITH_REFERENCE =
  'Try again. If it keeps happening, give this reference to support so they can find what happened.';
