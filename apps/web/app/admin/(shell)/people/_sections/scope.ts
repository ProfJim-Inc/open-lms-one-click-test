import type { Permission } from '@open-lms/contracts';

const SEE_PEOPLE: Permission = 'people.read';

/**
 * True for a person who sees everyone. False for one who sees people only over the teams they
 * manage: the API lists those people for them and keeps groups closed.
 */
export const seesEveryone = (me: { permissions: readonly Permission[] }): boolean =>
  me.permissions.includes(SEE_PEOPLE);

interface Viewer {
  permissions: readonly Permission[];
  unitRoles?: readonly { orgUnitId: string; permissions: readonly Permission[] }[];
}

interface Placed {
  id: string;
  /** The units above it. */
  path: readonly { id: string }[];
}

/**
 * True for a person who may open the people of this unit: they see everyone, or they see people
 * over this unit or one above it. It is the API's rule for the people list, so a name is a link
 * exactly when the person's page would open.
 */
export function seesPeopleOf(me: Viewer, unit: Placed): boolean {
  const line = new Set([unit.id, ...unit.path.map((step) => step.id)]);
  return (
    seesEveryone(me) ||
    (me.unitRoles ?? []).some(
      (held) => held.permissions.includes(SEE_PEOPLE) && line.has(held.orgUnitId),
    )
  );
}
