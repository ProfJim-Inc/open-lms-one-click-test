import type { Failure } from '../_actions/outcome';
import type { EnrolOutcome } from './rounds';

export const ENROL_COPY = {
  open: 'Enrol people',
  search: 'Search people by name or email',
  intro: 'Choose as many people as you like. Your choices stay while you search.',
  same: 'People who are already enrolled keep their place and their progress.',
  people: 'People to choose from',
  deactivated: 'Deactivated, so cannot be enrolled',
  none: 'Nobody matches. Try another name or email.',
  loading: 'Finding people',
  more: 'Show more people',
  chooseShown: 'Choose everyone shown',
  clear: 'Clear choices',
  close: 'Done',
  cancel: 'Cancel',
  retry: 'Try again',
  resultTitle: 'Not enrolled',
} as const;

export const people = (count: number): string => (count === 1 ? '1 person' : `${count} people`);

export const enrolTitle = (course: string): string => `Enrol people in ${course}`;
export const chosenText = (count: number): string =>
  count === 0 ? 'Nobody chosen yet' : `${people(count)} chosen`;
export const enrolLabel = (count: number): string =>
  count === 0 ? 'Enrol' : `Enrol ${people(count)}`;
export const runningText = (done: number, total: number): string =>
  `Enrolling: ${done} of ${total} done. Keep this window open.`;
export const doneText = (enrolled: number, total: number): string =>
  enrolled === total
    ? `${people(total)} enrolled.`
    : `${enrolled} of ${people(total)} enrolled. ${total - enrolled} not enrolled.`;

/** Why people could not be listed. Nothing was being saved, so it does not talk about saving. */
export function searchFailed(failure: Failure): string {
  switch (failure.kind) {
    case 'signed_out':
      return 'Your session has ended. Reload the page to sign in again.';
    case 'forbidden':
      return 'You can no longer see people. Your roles may have changed.';
    case 'unreachable':
      return 'The LMS could not be reached, so nobody is shown. Your choices are kept.';
    default:
      return 'People could not be shown. Your choices are kept.';
  }
}

const OUTCOME_TEXT: Readonly<Record<EnrolOutcome, string>> = {
  enrolled: 'enrolled.',
  deactivated: 'their account may be deactivated, or another change was being made. Try again.',
  gone: 'the person or the course no longer exists.',
  forbidden: 'you can no longer enrol people. Your roles may have changed.',
  signed_out: 'your session has ended. Reload the page to sign in again.',
  unreachable: 'the LMS could not be reached, so this may not have been saved.',
  failed: 'something went wrong on our side.',
};

export const outcomeText = (outcome: EnrolOutcome): string => OUTCOME_TEXT[outcome];
