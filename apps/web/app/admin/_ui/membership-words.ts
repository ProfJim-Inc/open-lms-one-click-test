import type { AuditEvent } from '@open-lms/contracts';
import { groupPhrase, inCourse } from './place-name';

export type AfterName = (role: string, place: AuditEvent['within']) => string;

/** What someone did with a group or an enrollment, said before the name. */
export const MEMBERSHIP_DID: Readonly<Record<string, string>> = {
  'group.created': 'created',
  'group.updated': 'changed',
  'group.deleted': 'deleted',
  'group.members_added': 'added people to',
  'group.members_removed': 'removed people from',
  'group.person_added': 'added',
  'group.person_removed': 'removed',
  'enrolment.added': 'enrolled',
  'enrolment.removed': 'took back the enrollment of',
  'enrolment_rule.created': 'added an enrolment rule to',
  'enrolment_rule.deleted': 'removed an enrolment rule from',
};

/** What follows the name of a person who was enrolled or put in a group. */
export const MEMBERSHIP_AFTER: Readonly<Record<string, AfterName>> = {
  'group.person_added': (_role, place) => `to ${groupPhrase(place)}`,
  'group.person_removed': (_role, place) => `from ${groupPhrase(place)}`,
  'enrolment.added': inCourse,
  'enrolment.removed': inCourse,
};
