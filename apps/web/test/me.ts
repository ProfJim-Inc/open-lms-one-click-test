import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type Role } from '@open-lms/contracts';
import type { Me, MeResult } from '../app/_api/me';

/** A person holding exactly the given roles and the permissions those roles carry. */
export function personWith(...roles: Role[]): Me {
  return {
    id: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
    organisationId: '9b2f6c1e-1d7a-4a39-8a44-6f6f3a2b7c22',
    email: 'someone@example.org',
    displayName: 'Someone Example',
    roles: ROLES.filter((role) => roles.includes(role)),
    permissions: PERMISSIONS.filter((permission) =>
      roles.some((role) => ROLE_PERMISSIONS[role].includes(permission)),
    ),
  };
}

export const signedInAs = (...roles: Role[]): MeResult => ({
  kind: 'ok',
  me: personWith(...roles),
});
