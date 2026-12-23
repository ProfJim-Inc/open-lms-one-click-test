import type { OrgUnit } from '@open-lms/contracts';
import type { RadioOption } from '@open-lms/maker-ui';
import { whyNot, type UnitReason } from '../_actions/rules';
import { KIND_LABELS, placeOf } from '../_copy/org-tree';

export const TO_TOP = 'top';
/** Where a unit is to go: a unit, the top, or not chosen yet. */
export type Place = OrgUnit | typeof TO_TOP | null;

const HERE = 'It is here now';
const SHORT: Partial<Record<UnitReason, string>> = {
  inside_itself: 'A unit cannot go under itself or inside itself',
  division_under_team: 'A division cannot go under a team',
};

function whyClosed(unit: OrgUnit, target: OrgUnit): string | undefined {
  if (target.id === unit.parentId) {
    return HERE;
  }
  const reason = whyNot({ kind: 'move', id: unit.id, parentId: target.id }, unit, target);
  return reason === null ? undefined : SHORT[reason];
}

/** The places a unit can be moved to: the top, then the units found. The ones it cannot go to say why. */
export function moveOptions(unit: OrgUnit, found: readonly OrgUnit[], place: Place): RadioOption[] {
  const chosen = typeof place === 'string' ? null : place;
  const kept = chosen && !found.some((target) => target.id === chosen.id) ? [chosen] : [];
  const atTop = unit.parentId === null;
  return [
    {
      value: TO_TOP,
      label: 'The top of the tree',
      disabled: atTop,
      description: atTop ? HERE : undefined,
    },
    ...[...kept, ...found].map((target) => {
      const closed = whyClosed(unit, target);
      return {
        value: target.id,
        label: target.name,
        disabled: closed !== undefined,
        description: closed ?? `${KIND_LABELS[target.kind]} · ${placeOf(target)}`,
      };
    }),
  ];
}
