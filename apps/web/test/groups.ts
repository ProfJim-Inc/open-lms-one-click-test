import type { Group, GroupMember } from '@open-lms/contracts';

export const GROUP_ID = '22222222-2222-4222-8222-222222222201';
export const MEMBER_ID = '11111111-1111-4111-8111-111111111111';

/** A group made by hand with two people in it, changed by what a test passes. */
export function aGroup(changes: Partial<Group> = {}): Group {
  return {
    id: GROUP_ID,
    name: 'Field sales',
    description: 'Everyone who sells on the road.',
    source: 'manual',
    memberCount: 2,
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-10-01T09:00:00.000Z',
    ...changes,
  };
}

/** An active person added by hand, changed by what a test passes. */
export function aMember(changes: Partial<GroupMember> = {}): GroupMember {
  return {
    id: MEMBER_ID,
    email: 'lena.okafor@example.org',
    displayName: 'Lena Okafor',
    status: 'active',
    sources: ['manual'],
    addedAt: '2026-10-02T09:00:00.000Z',
    ...changes,
  };
}
