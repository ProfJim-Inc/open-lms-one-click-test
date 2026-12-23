import type { MakerIconName } from '@open-lms/maker-ui';
import type { LearnerStateKind } from '../_guard/decide';

export type LearnerAction = 'sign_in' | 'sign_out' | 'retry' | 'my_courses';

/** Why one course cannot be shown, found when the page is drawn or while the learner is in it. */
export type CourseStateKind =
  | 'page_not_found'
  | 'course_not_found'
  | 'item_not_found'
  | 'not_enrolled'
  | 'course_unavailable'
  | 'unenrolled_midway'
  | 'unpublished_midway'
  | 'signed_out_midway'
  | 'error_midway';

/** Why sign-in did not finish. Drawn outside the learner frame, by `app/auth/problem`. */
export type SignInStateKind = 'sign_in_failed' | 'sign_in_unavailable' | 'sign_in_not_configured';

export type MessageKind = LearnerStateKind | CourseStateKind | SignInStateKind;

export interface LearnerCopy {
  icon: MakerIconName;
  title: string;
  body: string;
  actions: readonly LearnerAction[];
}

const NOT_AVAILABLE = 'This course is not available right now';
const SIGNED_OUT = 'You are signed out';
const TO_COURSES: readonly LearnerAction[] = ['my_courses'];

export const LEARNER_COPY: Readonly<Record<MessageKind, LearnerCopy>> = {
  signed_out: {
    icon: 'person',
    title: SIGNED_OUT,
    body: 'Sign in to open your courses.',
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
    body: 'An administrator has deactivated your account, so you cannot open your courses. Ask them to turn it back on if this is a mistake.',
    actions: ['sign_out'],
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
    body: 'Your courses could not load. Check your connection, then try again.',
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
    title: 'Your courses are not set up yet',
    body: 'This server is missing a setting it needs to reach the rest of the system. Give this reference to whoever runs it: the server log names the setting.',
    actions: [],
  },
  page_not_found: {
    icon: 'search',
    title: 'This page does not exist',
    body: 'The link may be old or mistyped. My courses lists every course you can open.',
    actions: TO_COURSES,
  },
  course_not_found: {
    icon: 'search',
    title: 'This course does not exist',
    body: 'The link may be old or mistyped. My courses lists every course you can open.',
    actions: TO_COURSES,
  },
  item_not_found: {
    icon: 'search',
    title: 'This item is not in the course',
    body: 'It may have been taken out, or the link may be old. Anything you did in it is saved.',
    actions: TO_COURSES,
  },
  not_enrolled: {
    icon: 'shield',
    title: 'You are not enrolled in this course',
    body: 'Ask the person who runs your courses if you should be.',
    actions: TO_COURSES,
  },
  course_unavailable: {
    icon: 'clock',
    title: NOT_AVAILABLE,
    body: 'It has been taken offline. Anything you did in it is saved.',
    actions: TO_COURSES,
  },
  unenrolled_midway: {
    icon: 'shield',
    title: 'You are no longer enrolled in this course',
    body: 'Your enrolment was removed while you were here. Your progress so far is saved.',
    actions: TO_COURSES,
  },
  unpublished_midway: {
    icon: 'clock',
    title: NOT_AVAILABLE,
    body: 'It was taken offline while you were here. Your progress so far is saved.',
    actions: TO_COURSES,
  },
  signed_out_midway: {
    icon: 'person',
    title: SIGNED_OUT,
    body: 'Your sign-in ended while you were here. Your progress up to the last save is kept. Sign in again to carry on.',
    actions: ['sign_in', 'retry'],
  },
  error_midway: {
    icon: 'error',
    title: 'Something went wrong',
    body: 'Your progress up to the last save is kept. Try again. If it keeps happening, tell support what you were doing and when.',
    actions: ['retry', 'my_courses'],
  },
  sign_in_failed: {
    icon: 'person',
    title: 'Sign-in did not finish',
    body: 'It may have taken too long, or been opened in another tab. Sign in again. If it keeps happening, tell your administrator.',
    actions: ['sign_in'],
  },
  sign_in_unavailable: {
    icon: 'clock',
    title: 'The sign-in server is not answering',
    body: 'Wait a minute, then sign in again.',
    actions: ['sign_in'],
  },
  sign_in_not_configured: {
    icon: 'alert',
    title: 'Sign-in is not set up yet',
    body: 'This server is missing a setting it needs for sign-in. Tell whoever runs it: the server log names the setting.',
    actions: [],
  },
};

export const ERROR_BODY_WITH_REFERENCE =
  'Try again. If it keeps happening, give this reference to support so they can find what happened.';
