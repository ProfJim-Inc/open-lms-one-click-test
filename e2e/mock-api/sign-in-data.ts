// What the mock's sign-in settings start with: a few group mappings and two sync tokens.
import type { GroupRoleMapping } from '@open-lms/contracts';

/** A sync token as the real API lists it (apps/api/src/routes/scim-tokens.ts): never its secret. */
export interface MockSyncToken {
  id: string;
  label: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface SignInState {
  mappings: GroupRoleMapping[];
  tokens: MockSyncToken[];
}

/** The unit `unit-manager` manages (see org-tree-data.ts), so its name can be looked up. */
export const ENGINEERING = 'aaaaaaaa-0000-4000-8000-000000000005';

const mapping = (
  n: number,
  groupPath: string,
  role: GroupRoleMapping['role'],
  orgUnitId: string | null = null,
): GroupRoleMapping => ({
  id: `cccccccc-0000-4000-8000-00000000000${n}`,
  groupPath,
  role,
  orgUnitId,
  createdAt: `2026-11-0${n}T09:00:00.000Z`,
});

export function seedSignIn(): SignInState {
  return {
    mappings: [
      mapping(1, '/Engineering/Leads', 'manager', ENGINEERING),
      mapping(2, '/IT-Platform', 'it_admin'),
      mapping(3, '/LMS-Admins', 'admin'),
      mapping(4, '/Learning and Development/Course authors', 'author'),
    ],
    tokens: [
      {
        id: 'dddddddd-0000-4000-8000-000000000002',
        label: 'Microsoft Entra ID',
        createdAt: '2026-12-01T09:00:00.000Z',
        lastUsedAt: '2026-12-21T06:30:00.000Z',
        revokedAt: null,
      },
      {
        id: 'dddddddd-0000-4000-8000-000000000001',
        label: null,
        createdAt: '2026-10-14T14:20:00.000Z',
        lastUsedAt: '2026-11-30T23:10:00.000Z',
        revokedAt: '2026-12-01T09:05:00.000Z',
      },
    ],
  };
}
