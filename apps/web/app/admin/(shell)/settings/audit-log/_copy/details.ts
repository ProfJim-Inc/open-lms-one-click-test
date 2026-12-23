import type { AuditEvent, AuditParty } from '@open-lms/contracts';
import { placeName } from '../../../../_ui/place-name';
import { providerDetail } from '../../../../_ui/providers';
import { roleLabel } from '../../../people/_copy/roles';
import { counted, MEMBERSHIP_DETAILS, PEOPLE_COUNTS } from './membership-details';

const FIELDS: Readonly<Record<string, string>> = {
  displayName: 'name',
  name: 'full name',
  email: 'email',
  userName: 'directory user name',
  externalId: 'directory id',
  invite: 'invitation',
};
const UNIT_FIELDS: Readonly<Record<string, string>> = {
  name: 'name',
  kind: 'type',
  parentId: 'place in the organisation',
};
const COURSE_FIELDS: Readonly<Record<string, string>> = {
  title: 'name',
  description: 'description',
  category: 'category',
  thumbnailUrl: 'picture',
  content: 'content',
};
const GROUP_FIELDS: Readonly<Record<string, string>> = { name: 'name', externalId: 'directory id' };
const LIBRARY_FIELDS: Readonly<Record<string, string>> = { title: 'name', thumbnail: 'picture' };
const PATH_FIELDS: Readonly<Record<string, string>> = { title: 'name' };
// The first setup, what an assistant may connect to, and the AI coach.
const ORGANISATION_FIELDS: Readonly<Record<string, string>> = {
  name: 'organisation name',
  signIn: 'sign-in',
  enabled: 'access for the organization',
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  coachOn: 'on or off',
  coachName: 'name',
  coachLink: 'link',
  coachPicture: 'picture',
};
const TOOL_FIELDS: Readonly<Record<string, string>> = {
  name: 'name',
  loginUrl: 'sign-in address',
  redirectUris: 'return addresses',
  jwksUrl: 'key address',
  publicJwk: 'public key',
  targetLinkUri: 'launch address',
  custom: 'custom settings',
  allowedFields: 'what it may know about learners',
};
const FIELDS_OF: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  unit: UNIT_FIELDS,
  course: COURSE_FIELDS,
  group: GROUP_FIELDS,
  library_item: LIBRARY_FIELDS,
  learning_path: PATH_FIELDS,
  lti_tool: TOOL_FIELDS,
  organisation: ORGANISATION_FIELDS,
  ai_provider: { endpoint: 'address' },
};
/** Who an enrolment rule or the assignment of a learning path is for. */
const COVERS: Readonly<Record<string, string>> = {
  person: 'a person',
  group: 'a group',
  unit: 'a team or division',
  organisation: 'everyone',
};
const LEARNER_FIELDS: Readonly<Record<string, string>> = {
  role: 'job role',
  team: 'teams',
  skills: 'skills to work on',
  docs: 'documents',
  tickets: 'support tickets',
};
const learnerFields = (fields: string[]): string =>
  fields.length === 0
    ? 'nothing'
    : fields.map((field) => LEARNER_FIELDS[field] ?? field).join(', ');
// Only of use to a machine. A kept name is said already, as what the record is about.
const UNSAID: readonly string[] = [
  'name',
  'ruleId',
  'assignmentId',
  'videoId',
  'replacedVideoId',
  'contentType',
];
const DUE: Readonly<Record<string, string>> = {
  none: 'No due date',
  fixed: 'Due on a fixed date',
  relative: 'Due a number of days after it starts',
};
const VIDEO_REFUSED: Readonly<Record<string, string>> = {
  not_a_video: 'it is not an MP4 or WebM video',
  codec: 'browsers cannot play it',
  duration: 'its length cannot be read',
  too_long: 'it is longer than a day',
  unreadable: 'the file is damaged',
};
const ORGANISATION = 'organisation';
/** Today's names of the teams and divisions the records are about, by id. */
export type UnitNames = Readonly<Record<string, string>>;
export const UNIT_DETAILS = ['unitId', 'orgUnitId', 'previousOrgUnitId'] as const;
export const DELETED_UNIT = 'a deleted team or division';
export const isUnitId = (value: unknown): value is string =>
  typeof value === 'string' && value !== ORGANISATION;
const unitText = ([unit = '']: string[], units: UnitNames): string => {
  if (unit === ORGANISATION) {
    return 'the whole organisation';
  }
  return (Object.hasOwn(units, unit) ? units[unit] : undefined) ?? 'one team or division';
};

const roleNames = (roles: string[]): string => roles.map(roleLabel).join(', ');
const list = (value: string | string[]): string[] => (Array.isArray(value) ? value : [value]);

/** One line per detail. They are names only: which field, role or status, never a value. */
const DETAILS: Readonly<Record<string, (value: string[], units: UnitNames) => string>> = {
  role: (roles) => `Role: ${roleNames(roles)}`,
  unitId: (unit, units) => `Where: ${unitText(unit, units)}`,
  orgUnitId: (unit, units) => `Covers: ${unitText(unit, units)}`,
  groupPath: ([path]) => `Group: ${path}`,
  mappingId: () => 'From a sign-in group',
  previousRole: (roles) => `Role before: ${roleNames(roles)}`,
  previousOrgUnitId: (unit, units) => `Covered before: ${unitText(unit, units)}`,
  previousGroupPath: ([path]) => `Group before: ${path}`,
  status: ([status]) => (status === 'invited' ? 'Has not signed in yet' : 'Can sign in again'),
  provider: ([provider = '']) => providerDetail(provider),
  allowedFields: (fields) => `May read: ${learnerFields(fields)}`,
  previousAllowedFields: (fields) => `Could read before: ${learnerFields(fields)}`,
  due: ([due = '']) => DUE[due] ?? `Due: ${due}`,
  reason: ([reason = '']) => `Why: ${VIDEO_REFUSED[reason] ?? reason}`,
  version: ([version]) => `Package version ${version}`,
  scormVersion: ([version]) => `SCORM ${version}`,
  itemId: () => 'For one item of the course',
  ...MEMBERSHIP_DETAILS,
};

const MODULE_CHANGES = [
  ['modulesAdded', 'itemsAdded', 'added'],
  ['modulesChanged', 'itemsChanged', 'changed'],
  ['modulesRemoved', 'itemsRemoved', 'removed'],
] as const;
const MODULE_COUNTS: ReadonlySet<string> = new Set(
  MODULE_CHANGES.flatMap(([modules, items]) => [modules, items]),
);
const NONE = '0';

/** "1 module and 2 items added", a line for each way the modules changed. */
function moduleLines(details: AuditEvent['details']): string[] {
  const said = (key: string, one: string, many: string): string[] => {
    const [count = NONE] = list(details[key] ?? NONE);
    return count === NONE ? [] : [counted(count, one, many)];
  };
  return MODULE_CHANGES.flatMap(([modules, items, how]) => {
    const parts = [...said(modules, 'module', 'modules'), ...said(items, 'item', 'items')];
    return parts.length > 0 ? [`${parts.join(' and ')} ${how}`] : [];
  });
}

const BEFORE = /^previous([A-Z])/;
/** `previousRole` and `role` are both sent even when only something else changed. */
function isUnchanged(details: AuditEvent['details'], key: string): boolean {
  const now = key.replace(BEFORE, (_, first: string) => first.toLowerCase());
  return now !== key && details[now] === details[key];
}

function changedText(fields: string[], subject: AuditParty): string {
  const words = FIELDS_OF[subject.type] ?? FIELDS;
  return `Changed: ${fields.map((field) => words[field] ?? field).join(', ')}`;
}

function coversText([kind = '']: string[], subject: AuditParty): string {
  const what = subject.type === 'learning_path' ? 'Assigned to' : 'Enrols';
  return `${what}: ${COVERS[kind] ?? kind}`;
}

// A count of nobody and nothing says nothing.
const isSaid = (details: AuditEvent['details'], key: string): boolean =>
  !UNSAID.includes(key) &&
  !MODULE_COUNTS.has(key) &&
  !isUnchanged(details, key) &&
  !(PEOPLE_COUNTS.includes(key) && details[key] === NONE);

export function detailLines(
  { details, subject, within }: Pick<AuditEvent, 'details' | 'subject' | 'within'>,
  units: UnitNames = {},
): string[] {
  const said = Object.entries(details).filter(([key]) => isSaid(details, key));
  const lines = said.map(([key, value]) => {
    if (key === 'changed') {
      return changedText(list(value), subject);
    }
    if (key === 'kind') {
      return coversText(list(value), subject);
    }
    if (key === 'courseId') {
      return `Course: ${placeName('course', within)}`;
    }
    if (key === 'groupId') {
      return `Group: ${placeName('group', within)}`;
    }
    const say = Object.hasOwn(DETAILS, key) ? DETAILS[key] : undefined;
    return say ? say(list(value), units) : `${key}: ${list(value).join(', ')}`;
  });
  return [...moduleLines(details), ...lines];
}
