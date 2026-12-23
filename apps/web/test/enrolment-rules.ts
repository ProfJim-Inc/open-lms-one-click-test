import type { EnrolmentRule } from '@open-lms/contracts';
import { COURSE_ID } from './courses';
import { GROUP_ID } from './groups';

export const RULE_ID = '66666666-6666-4666-8666-666666666601';
export const UNIT_ID = '77777777-7777-4777-8777-777777777701';

/** A rule that gives the course to a group, changed by what a test passes. */
export function aRule(changes: Partial<EnrolmentRule> = {}): EnrolmentRule {
  return {
    id: RULE_ID,
    courseId: COURSE_ID,
    target: { kind: 'group', groupId: GROUP_ID, name: 'Field sales' },
    createdAt: '2026-12-01T09:00:00.000Z',
    ...changes,
  };
}
