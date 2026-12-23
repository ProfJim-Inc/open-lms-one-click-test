import { permissionsOf, unitPermissionsOf, type InviteLanding } from '@open-lms/contracts';

interface RoleHeld {
  role: string;
  orgUnitId: string | null;
}

/** The admin area for anyone whose roles let them do something there, the learner home otherwise. */
export function landingOf(roles: readonly RoleHeld[]): InviteLanding {
  const everywhere = roles.filter((held) => held.orgUnitId === null).map((held) => held.role);
  const overUnits = roles.filter((held) => held.orgUnitId !== null);
  const admin =
    permissionsOf(everywhere).length > 0 ||
    overUnits.some((held) => unitPermissionsOf(held.role).length > 0);
  return admin ? '/admin' : '/';
}
