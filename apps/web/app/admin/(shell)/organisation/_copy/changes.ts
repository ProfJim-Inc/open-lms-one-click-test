import { ORG_UNIT_LEVELS_MAX, type OrgUnit } from '@open-lms/contracts';
import type { UnitChangeResult } from '../_actions/change';
import type { InUse, Refusal, UnitReason } from '../_actions/rules';
import { ASSIGN_COPY } from '../../courses/_assigned/assign-copy';
import { COPY as PATH_COPY } from '../../courses/paths/_assigned/copy';
import { UNITS_TITLE } from '../../roles/_copy/screen';
import { TITLE as MAPPINGS_TITLE } from '../../settings/sign-in/_copy/mappings';
import { peopleCount, sourceName, unitCount } from './org-tree';

/** The result of a change as the screens hold it; `not_sent` is a call that never left. */
export type ShownResult = UnitChangeResult | { kind: 'not_sent' };

const REASONS: Readonly<Record<UnitReason, string>> = {
  synced: 'A sync keeps this unit. Change it where the sync reads from.',
  inside_itself: 'A unit cannot go under itself or under a unit inside it. Choose another place.',
  division_under_team: 'A division cannot go under a team. Choose a division or the top.',
  name_taken: 'Another unit in the same place already has this name. Choose another name.',
  in_use: 'This unit is still in use. Move or remove what is in it first.',
  parent_gone: 'The unit you chose to put it under no longer exists. Choose another.',
  permission_lost:
    'You no longer have permission to do this. Your access changed while this page was open.',
  too_deep: `The tree can be at most ${ORG_UNIT_LEVELS_MAX} levels deep, and this would go past that. Choose a place higher up.`,
  conflict:
    'This does not fit the tree as it is now. Someone else may be changing it. Try again, or choose another place.',
};

function stillThere(inUse: Partial<InUse>): string[] {
  const { units = 0, people = 0 } = inUse;
  return [
    ...(units > 0 ? [`${unitCount(units)} under it`] : []),
    ...(people > 0 ? [`${peopleCount(people)} in it`] : []),
    ...(inUse.roles ? ['someone who manages it'] : []),
    ...(inUse.rules ? ['courses assigned to it'] : []),
    ...(inUse.paths ? ['learning paths assigned to it'] : []),
    ...(inUse.mappings ? ['sign-in groups that give a role over it'] : []),
  ];
}

const joined = (parts: readonly string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;

// Units and people are moved on this page; these are changed on others.
const WHERE = {
  roles: `Managers are removed on the Roles page, under "${UNITS_TITLE}".`,
  rules: `Courses are taken from it on each course's page, under "${ASSIGN_COPY.title}".`,
  paths: `Learning paths are taken from it on each path's page, under "${PATH_COPY.title}".`,
  mappings: `Sign-in groups are removed in the sign-in settings, under "${MAPPINGS_TITLE}".`,
} as const;
const ELSEWHERE = ['roles', 'rules', 'paths', 'mappings'] as const;
const UNNAMED =
  'Something this page cannot name still uses this unit, so it cannot be deleted yet.';
const UNNAMED_TOO = 'Something else that this page cannot name uses it as well.';

/** Why a unit cannot be deleted yet, naming what is in it, or null when nothing known is. */
export function inUseCopy(inUse: Partial<InUse>): string | null {
  const parts = stillThere(inUse);
  if (parts.length === 0) {
    return inUse.other ? UNNAMED : null;
  }
  const why = `This unit still has ${joined(parts)}. Move or remove them first.`;
  const where = ELSEWHERE.filter((held) => inUse[held]).map((held) => WHERE[held]);
  return [why, ...where, ...(inUse.other ? [UNNAMED_TOO] : [])].join(' ');
}

export const refusalCopy = ({ reason, inUse }: Refusal): string =>
  (inUse && inUseCopy(inUse)) ?? REASONS[reason];

const NAME_RULE = 'Give the unit a name of up to 200 characters, on one line.';
export const nameError = (value: string): string =>
  value.trim() === '' ? 'Give the unit a name.' : NAME_RULE;

/** What to say after a change that was not made, or null when it was. */
export function resultCopy(result: ShownResult): string | null {
  switch (result.kind) {
    case 'done':
      return null;
    case 'refused':
      return refusalCopy(result.refusal);
    case 'invalid':
      return NAME_RULE;
    case 'gone':
      return 'This unit no longer exists. Someone may have deleted it.';
    case 'unreachable':
      return 'We did not get a clear answer from the server, so this change may or may not have been saved. Reload to see.';
    case 'signed_out':
      return 'Your sign-in has changed. Reload the page to see where you stand.';
    case 'not_sent':
      return 'The change could not be sent. Check your connection, then try again.';
    default:
      return result.requestId === null
        ? 'Something went wrong and the change was not saved. Try again.'
        : `Something went wrong and the change was not saved. Try again, or give support this reference: ${result.requestId}`;
  }
}

/** Said on a unit a sync keeps, in place of the change buttons. */
export const syncedCopy = (unit: OrgUnit): string =>
  `This unit is kept by ${sourceName(unit.source)}. Rename, move or delete it there.`;

export const DELETE_COPY = {
  ask: (name: string): string => `Delete ${name}?`,
  blocked: (name: string): string => `${name} cannot be deleted yet`,
  warning: 'The unit is removed from the tree. This cannot be undone.',
  confirm: 'Delete unit',
  cancel: 'Cancel',
  close: 'Close',
};

export const DONE_COPY = {
  added: (name: string): string => `${name} added.`,
  renamed: (name: string): string => `Renamed to ${name}.`,
  moved: (name: string, place: string): string => `${name} moved. It is now here: ${place}.`,
  deleted: (name: string): string => `${name} deleted.`,
};
