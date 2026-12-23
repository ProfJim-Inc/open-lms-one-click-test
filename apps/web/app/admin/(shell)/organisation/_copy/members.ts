import type { MemberResult } from '../_actions/member';
import { refusalCopy, resultCopy } from './changes';
import { sourceName } from './org-tree';

/** The result of a change as the screens hold it; `not_sent` is a call that never left. */
export type ShownMemberResult = MemberResult | { kind: 'not_sent' };

export const MEMBER_COPY = {
  add: 'Add people',
  addHint: 'They also get any courses that enrol this unit.',
  addSubmit: 'Add to unit',
  deactivated: 'This person is deactivated, so they cannot be added to a unit.',
  remove: 'Remove from unit',
  reload: 'Reload',
};

export const addTitle = (name: string, unit: string): string => `Add ${name} to ${unit}?`;
// Starts with the words the button shows, so asking for it by voice works.
export const removeLabel = (name: string): string => `${MEMBER_COPY.remove}: ${name}`;
export const removeTitle = (name: string, unit: string): string => `Remove ${name} from ${unit}?`;

const listed = (sources: readonly string[]): string => sources.map(sourceName).join(' and ');
const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const REMOVE_TEXT =
  'They leave this unit only and are not moved to another: if it is the only unit they are in, they will be in none until someone adds them to one. Courses they have only through this unit are taken away, and their progress is kept.';

/**
 * What removing one person does, as the API does it: only the place given by hand in this unit
 * goes. `alsoBy` is what else placed them here, which stays.
 */
export const removeText = (alsoBy: readonly string[]): string =>
  alsoBy.length === 0
    ? REMOVE_TEXT
    : `${REMOVE_TEXT} ${sentence(listed(alsoBy))} also keeps them in this unit, so they stay in it until that changes there.`;

type Named = Exclude<
  ShownMemberResult['kind'],
  'removed' | 'refused' | 'unreachable' | 'signed_out' | 'failed' | 'not_sent'
>;

const NAMED: Readonly<Record<Named, (name: string) => string>> = {
  added: (name) => `${name} is now in this unit.`,
  not_placed: (name) =>
    `${name} was not added. They may be deactivated, or someone else may be changing this unit right now. Try again.`,
  by_source: (name) =>
    `A sync placed ${name} here, so they cannot be removed here. Remove them where the sync reads from.`,
  busy: () => 'Someone else is changing this unit or this person right now. Try again.',
  gone: (name) =>
    `Nothing was changed: the unit or ${name} no longer exists, or they were already removed. The list has been read again.`,
};

/** What to say once a change of who is in a unit has an answer. */
export function memberResultCopy(result: ShownMemberResult, name: string): string {
  switch (result.kind) {
    case 'removed':
      return result.still.length === 0
        ? `${name} was removed from this unit.`
        : `${name} is no longer placed here by hand, but ${listed(result.still)} still keeps them in this unit.`;
    case 'refused':
      return refusalCopy({ reason: 'permission_lost' });
    case 'unreachable':
    case 'signed_out':
    case 'failed':
    case 'not_sent':
      return resultCopy(result) ?? '';
    default:
      return NAMED[result.kind](name);
  }
}

/** True when the change was made, so the answer is good news. */
export const memberChangeDone = (result: ShownMemberResult): boolean =>
  result.kind === 'added' || result.kind === 'removed';
