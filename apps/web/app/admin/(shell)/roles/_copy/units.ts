import { sourceLabel } from '../../people/_copy/roles';
import type { UnitRoleResult } from '../_actions/unit-role';
import { BLOCK_COPY } from './screen';

export const PICK_UNIT = 'Choose a unit';
export const PICK_UNIT_HINT = 'Type part of the name of a team or division.';
export const PICK_UNIT_FAILED = 'Units could not be searched just now. Try again.';
export const NO_UNIT_CHOSEN = 'Choose a unit to see who manages it.';
export const NO_UNITS =
  'There are no teams or divisions yet. Add one on the Teams page, then give it a manager here.';
export const TO_TEAMS = 'Go to Teams';
export const UNIT_MISSING = 'This unit no longer exists, or you cannot see it. Choose another one.';
export const NO_MANAGERS = 'No one manages this unit yet.';
export const MORE_MANAGERS = 'Only the first 100 managers are shown.';
export const GIVE_MANAGER = 'Make someone a manager of this unit';
export const CONFIRM_MANAGER = 'Make manager';
export const managersCaption = (unit: string): string => `Managers of ${unit}`;
export const confirmManager = (name: string, unit: string): string =>
  `Make ${name} a manager of ${unit}?`;
export const CONFIRM_MANAGER_TEXT =
  'They will see the people of this unit and every unit below it, and how they are doing.';
export const removeManager = (name: string, unit: string): string =>
  `Remove ${name} as a manager of ${unit}`;
export const BY_SOURCE_NOTE = 'Given by a sync or a sign-in group, so it cannot be removed here.';

const listed = (sources: readonly string[]): string => sources.map(sourceLabel).join(' and ');

type Fixed = Exclude<UnitRoleResult['kind'], 'given' | 'removed' | 'failed'>;

const FIXED: Readonly<Record<Fixed, string>> = {
  deactivated: BLOCK_COPY.deactivated,
  above_you: BLOCK_COPY.above_you,
  by_source: BY_SOURCE_NOTE,
  gone: 'The unit or the person no longer exists, or the role was already removed. Reload to see.',
  refused:
    'You no longer have permission to do this. Your access changed while this page was open.',
  unreachable:
    'We did not get a clear answer from the server, so this change may or may not have been saved. Reload to see.',
  signed_out: 'Your sign-in has changed. Reloading.',
};
const FAILED = 'Something went wrong and the change was not saved. Try again.';

/** What to say once a change of a manager over a unit has an answer. */
export function unitResultCopy(result: UnitRoleResult, name: string): string {
  if (result.kind === 'given') {
    return `${name} is now a manager of this unit.`;
  }
  if (result.kind === 'removed') {
    return result.still.length > 0
      ? `Removed here, but ${name} is still a manager from ${listed(result.still)}.`
      : `${name} is no longer a manager of this unit.`;
  }
  if (result.kind === 'failed') {
    return result.requestId ? `${FAILED} Reference: ${result.requestId}` : FAILED;
  }
  return FIXED[result.kind];
}

/** True when the change was made, so the answer is good news. */
export const unitChangeDone = (result: UnitRoleResult): boolean =>
  result.kind === 'given' || result.kind === 'removed';
