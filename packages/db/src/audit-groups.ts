import { type Deleted, deleted } from './audit-names.js';
import { count } from './audit-people.js';
import { id, oneOf } from './audit-roles.js';

const GROUP_FIELDS = ['name', 'description', 'externalId'] as const;
export type GroupField = (typeof GROUP_FIELDS)[number];
type InGroup = { groupId: string };

// The directory's older records hold no fields and no counts.
type GroupChange = { changed?: GroupField[] };
type HowMany = { people?: string };
type GroupDeleted = Deleted & { members?: string };

export interface GroupAuditDetails {
  'group.created': Record<string, never>;
  'group.updated': GroupChange;
  'group.deleted': GroupDeleted;
  'group.members_added': HowMany;
  'group.members_removed': HowMany;
  'group.person_added': InGroup;
  'group.person_removed': InGroup;
}

const howMany = ({ people }: HowMany): HowMany =>
  people === undefined ? {} : { people: count(people) };
const inGroup = ({ groupId }: InGroup): InGroup => ({ groupId: id(groupId) });

/** What a group record keeps: changed fields, how many people, the group one of them is in. */
export const GROUP_DETAILS: {
  [A in keyof GroupAuditDetails]: (given: GroupAuditDetails[A]) => GroupAuditDetails[A];
} = {
  'group.created': () => ({}),
  'group.updated': ({ changed }) =>
    changed === undefined
      ? {}
      : { changed: changed.map((field) => oneOf(GROUP_FIELDS, field, 'a changed field')) },
  'group.deleted': ({ members, ...given }) => ({
    ...deleted(given),
    ...(members === undefined ? {} : { members: count(members) }),
  }),
  'group.members_added': howMany,
  'group.members_removed': howMany,
  'group.person_added': inGroup,
  'group.person_removed': inGroup,
};

export const GROUP_TARGETS: Record<keyof GroupAuditDetails, string> = {
  'group.created': 'group',
  'group.updated': 'group',
  'group.deleted': 'group',
  'group.members_added': 'group',
  'group.members_removed': 'group',
  // About the person, so the log can be filtered by them: the group is in the details.
  'group.person_added': 'person',
  'group.person_removed': 'person',
};
