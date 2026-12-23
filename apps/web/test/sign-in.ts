import type { GroupRoleMapping } from '@open-lms/contracts';
import type { ScimToken } from '@open-lms/contracts';

export const MAPPING_ID = '6a1f0c52-8f0e-4d5e-9a57-2f1f8f0c0a01';
export const TOKEN_ID = '7b2a1d63-9a1f-4e6f-8b68-3a2a9a1d1b02';
export const UNIT_ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';

/** The group /LMS-Admins gives the admin role, changed by what a test passes. */
export function aMapping(changes: Partial<GroupRoleMapping> = {}): GroupRoleMapping {
  return {
    id: MAPPING_ID,
    groupPath: '/LMS-Admins',
    role: 'admin',
    orgUnitId: null,
    createdAt: '2026-12-01T09:00:00.000Z',
    ...changes,
  };
}

/** A token named "Directory sync" that was never used, changed by what a test passes. */
export function aToken(changes: Partial<ScimToken> = {}): ScimToken {
  return {
    id: TOKEN_ID,
    label: 'Directory sync',
    createdAt: '2026-12-01T09:00:00.000Z',
    lastUsedAt: null,
    revokedAt: null,
    ...changes,
  };
}
