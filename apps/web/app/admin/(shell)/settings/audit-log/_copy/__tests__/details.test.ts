import { AUDIT_ACTIONS, type AuditAction, type AuditEvent } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { detailLines, type UnitNames } from '../details';

const ID = '11111111-1111-4111-8111-111111111101';
const ROLE = { role: 'manager', mappingId: ID };
const RULE = { ruleId: ID, kind: 'group' };
const ASSIGNED = { assignmentId: ID, kind: 'unit', due: 'fixed' };
const MAPPING = { groupPath: '/Staff', role: 'manager', orgUnitId: ID };

/** Everything the API stores for each kind of change. A new kind has to be added here. */
const STORED: Record<AuditAction, [type: string, details: AuditEvent['details']]> = {
  'scim_token.created': ['scim_token', {}],
  'scim_token.revoked': ['scim_token', {}],
  'group_role_mapping.created': ['group_role_mapping', MAPPING],
  'group_role_mapping.updated': [
    'group_role_mapping',
    {
      ...MAPPING,
      previousGroupPath: '/Old',
      previousRole: 'author',
      previousOrgUnitId: 'organisation',
    },
  ],
  'group_role_mapping.deleted': ['group_role_mapping', MAPPING],
  'group.created': ['group', {}],
  'group.updated': ['group', { changed: ['name', 'description', 'externalId'] }],
  'group.deleted': ['group', { name: 'Field sales', members: '3' }],
  'group.members_added': ['group', { people: '3' }],
  'group.members_removed': ['group', { people: '1' }],
  'group.person_added': ['person', { groupId: ID }],
  'group.person_removed': ['person', { groupId: ID }],
  'person.removed': ['person', {}],
  'person.restored': ['person', {}],
  'person.created': ['person', {}],
  'person.imported': ['person', { added: '2', existing: '1' }],
  'person.updated': [
    'person',
    { changed: ['displayName', 'email', 'userName', 'name', 'externalId', 'invite'] },
  ],
  'person.deactivated': ['person', {}],
  'person.reactivated': ['person', { status: 'invited' }],
  'role.given': ['person', ROLE],
  'role.removed': ['person', ROLE],
  'lti_tool.registered': ['lti_tool', {}],
  'lti_tool.changed': [
    'lti_tool',
    {
      changed: [
        'name',
        'loginUrl',
        'redirectUris',
        'jwksUrl',
        'publicJwk',
        'targetLinkUri',
        'custom',
        'allowedFields',
      ],
    },
  ],
  'lti_tool.removed': ['lti_tool', {}],
  'lti_key.rotated': ['lti_platform_key', {}],
  'video_upload.started': ['video', {}],
  'video_upload.cancelled': ['video', {}],
  'video_upload.refused': ['video', { reason: 'not_a_video' }],
  'course.video_attached': [
    'course',
    { videoId: ID, replacedVideoId: ID, contentType: 'video/mp4' },
  ],
  'course.video_detached': ['course', { videoId: ID }],
  'unit.role_given': ['person', { ...ROLE, unitId: ID }],
  'unit.role_removed': ['person', { ...ROLE, unitId: ID }],
  'ai_coach.changed': [
    'organisation',
    { changed: ['coachOn', 'coachName', 'coachLink', 'coachPicture'] },
  ],
  'brand.look_changed': ['organisation', {}],
  'brand.logo_changed': ['organisation', {}],
  'brand.logo_removed': ['organisation', {}],
  'brand.background_changed': ['organisation', {}],
  'brand.background_removed': ['organisation', {}],
  'course.created': ['course', {}],
  'course.updated': [
    'course',
    { changed: ['title', 'description', 'category', 'thumbnailUrl', 'content'] },
  ],
  'course.published': ['course', {}],
  'course.unpublished': ['course', {}],
  'course.deleted': ['course', { name: 'Field sales' }],
  'course.scorm_package_added': ['course', { version: '1', scormVersion: '1.2', itemId: ID }],
  'course.cmi5_package_added': ['course', { version: '1', itemId: ID }],
  'course.modules_changed': [
    'course',
    {
      modulesAdded: '1',
      modulesChanged: '1',
      modulesRemoved: '0',
      itemsAdded: '2',
      itemsChanged: '0',
      itemsRemoved: '3',
    },
  ],
  'enrolment.added': ['person', { courseId: ID }],
  'enrolment.removed': ['person', { courseId: ID, keptBy: 'rule' }],
  'enrolment_rule.created': ['course', RULE],
  'enrolment_rule.deleted': ['course', RULE],
  'learning_path.created': ['learning_path', {}],
  'learning_path.updated': ['learning_path', { changed: ['title', 'description'] }],
  'learning_path.deleted': ['learning_path', { name: 'Field sales' }],
  'learning_path.courses_set': ['learning_path', {}],
  'learning_path.assigned': ['learning_path', ASSIGNED],
  'learning_path.assignment_changed': ['learning_path', ASSIGNED],
  'learning_path.unassigned': ['learning_path', ASSIGNED],
  'library_item.created': ['library_item', {}],
  'library_item.updated': [
    'library_item',
    { changed: ['title', 'description', 'content', 'thumbnail'] },
  ],
  'library_item.archived': ['library_item', {}],
  'library_item.restored': ['library_item', {}],
  'unit.created': ['unit', {}],
  'unit.updated': ['unit', { changed: ['name', 'kind', 'parentId'] }],
  'unit.deleted': ['unit', { name: 'Field sales' }],
  'unit.member_added': ['person', { unitId: ID }],
  'unit.member_removed': ['person', { unitId: ID }],
  'connector.connected': ['connector', { provider: 'hubspot' }],
  'connector.disconnected': ['connector', { provider: 'hubspot' }],
  'connector.own_connected': ['connector', { provider: 'google_drive' }],
  'connector.own_disconnected': ['connector', { provider: 'google_drive' }],
  'connector_app.saved': ['connector_app', { provider: 'google_drive' }],
  'connector_app.removed': ['connector_app', { provider: 'google_drive' }],
  'ai_provider.saved': [
    'ai_provider',
    { provider: 'azure_openai', changed: ['key', 'model', 'endpoint'] },
  ],
  'ai_provider.removed': ['ai_provider', { provider: 'openai' }],
  'ai_provider.chosen': ['ai_provider', { provider: 'openai' }],
  'mcp.settings_updated': ['organisation', { changed: ['enabled', 'chatgpt', 'claude'] }],
  'context_policy.updated': [
    'course',
    {
      allowedFields: ['role', 'team', 'skills', 'accounts', 'deals', 'docs', 'tickets'],
      previousAllowedFields: [],
    },
  ],
  'organisation.setup_completed': [
    'organisation',
    { changed: ['name', 'signIn', 'people', 'content'] },
  ],
};
// A detail without words: "itemsAdded: 0", or a field such as "thumbnailUrl".
const RAW = /^[a-z]\w*: |\b[a-z]+[A-Z]\w*|\b[a-z]+_[a-z]+/;

const linesOf = (details: AuditEvent['details'], units: UnitNames = {}, type = 'person') =>
  detailLines({ details, subject: { type, id: ID, name: null, status: 'active' } }, units);

describe('the details of a record', () => {
  it('names changed fields, roles and statuses in plain words', () => {
    expect(linesOf({ changed: ['displayName', 'email'] })).toEqual(['Changed: name, email']);
    expect(linesOf({ role: 'it_admin' })).toEqual(['Role: IT admin']);
    expect(linesOf({ provider: 'hubspot' })).toEqual(['Connector: HubSpot']);
    expect(linesOf({ provider: 'google', changed: ['key'] })).toEqual([
      'Provider: Google Gemini',
      'Changed: key',
    ]);
    expect(linesOf({ status: 'invited' })).toEqual(['Has not signed in yet']);
    expect(linesOf({})).toEqual([]);
  });

  it('says why a video was refused, and keeps the ids of videos to itself', () => {
    expect(linesOf({ reason: 'codec' })).toEqual(['Why: browsers cannot play it']);
    expect(linesOf({ reason: 'something_new' })).toEqual(['Why: something_new']);
    const attached = { videoId: 'v2', replacedVideoId: 'v1', contentType: 'video/mp4' };
    expect(linesOf(attached)).toEqual([]);
  });

  it.each([
    ['group', 'Enrols: a group'],
    ['unit', 'Enrols: a team or division'],
    ['organisation', 'Enrols: everyone'],
  ])('says who an enrolment rule for a %s covers, without its id', (kind, words) => {
    const ruleId = '11111111-1111-4111-8111-111111111109';
    expect(linesOf({ ruleId, kind })).toEqual([words]);
  });

  it.each([
    ['person', 'none', 'Assigned to: a person', 'No due date'],
    ['group', 'fixed', 'Assigned to: a group', 'Due on a fixed date'],
    ['unit', 'relative', 'Assigned to: a team or division', 'Due a number of days after it starts'],
    ['organisation', 'none', 'Assigned to: everyone', 'No due date'],
  ])(
    'says who a learning path is assigned to (%s), and how it is due (%s)',
    (kind, due, ...said) => {
      const assignmentId = '11111111-1111-4111-8111-111111111108';
      expect(linesOf({ assignmentId, kind, due }, {}, 'learning_path')).toEqual(said);
    },
  );

  it('says which team or division a role is in, and when a sign-in group gave it', () => {
    const details = { role: 'manager', mappingId: 'm1', unitId: 'u1' };
    expect(linesOf(details, { u1: 'Sales' })).toEqual([
      'Role: Manager',
      'From a sign-in group',
      'Where: Sales',
    ]);
    expect(linesOf({ unitId: 'u1' })).toEqual(['Where: one team or division']);
  });

  it('names the course a person was enrolled in, and what keeps them enrolled', () => {
    const subject = { type: 'person', id: ID, name: 'Li Wei', status: 'active' } as const;
    const within = { ...subject, type: 'course', name: 'Fire safety' };
    const details = { courseId: ID };
    expect(detailLines({ details, subject, within })).toEqual(['Course: Fire safety']);
    expect(detailLines({ details: { ...details, keptBy: 'rule' }, subject, within })).toEqual([
      'Course: Fire safety',
      'Still enrolled by an enrollment rule',
    ]);
    expect(linesOf({ ...details, keptBy: 'path' })).toEqual([
      'Course: a course',
      'Still enrolled by a learning path',
    ]);
  });

  it('says how many people a group change was about, and which group for one person', () => {
    expect(linesOf({ people: '3' }, {}, 'group')).toEqual(['3 people']);
    expect(linesOf({ name: 'Wardens', members: '1' }, {}, 'group')).toEqual(['Had 1 person in it']);
    expect(linesOf({ name: 'Wardens', members: '0' }, {}, 'group')).toEqual([]);
    expect(linesOf({ changed: ['name', 'externalId'] }, {}, 'group')).toEqual([
      'Changed: name, directory id',
    ]);
    const subject = { type: 'person', id: ID, name: 'Li Wei', status: 'active' } as const;
    const within = { ...subject, type: 'group', name: null, status: 'deleted' as const };
    expect(detailLines({ details: { groupId: ID }, subject, within })).toEqual([
      'Group: a deleted group',
    ]);
  });

  it('says what changed about a team or division in its own words', () => {
    const details = { changed: ['name', 'kind', 'parentId'] };
    expect(linesOf(details, {}, 'unit')).toEqual([
      'Changed: name, type, place in the organisation',
    ]);
    expect(linesOf({ changed: ['name'] })).toEqual(['Changed: full name']);
  });

  it('says what changed about a course in its own words', () => {
    const details = { changed: ['title', 'category', 'thumbnailUrl', 'content'] };
    expect(linesOf(details, {}, 'course')).toEqual(['Changed: name, category, picture, content']);
  });

  it('says what changed about an outside tool in its own words', () => {
    const details = { changed: ['name', 'redirectUris', 'jwksUrl', 'allowedFields'] };
    expect(linesOf(details, {}, 'lti_tool')).toEqual([
      'Changed: name, return addresses, key address, what it may know about learners',
    ]);
  });

  it('names the settings changed during setup', () => {
    const details = { changed: ['name', 'signIn', 'people', 'content'] };
    expect(linesOf(details, {}, 'organisation')).toEqual([
      'Changed: organisation name, sign-in, people, content',
    ]);
  });

  it('says what a rule for a sign-in group was before, for what changed only', () => {
    const details = {
      groupPath: '/Staff',
      role: 'manager',
      orgUnitId: 'u1',
      previousGroupPath: '/Staff',
      previousRole: 'author',
      previousOrgUnitId: 'organisation',
    };
    expect(linesOf(details, { u1: 'Sales' })).toEqual([
      'Group: /Staff',
      'Role: Manager',
      'Covers: Sales',
      'Role before: Creator',
      'Covered before: the whole organisation',
    ]);
  });

  it('says what a coach may read now and could read before', () => {
    const details = {
      allowedFields: ['role', 'team', 'skills', 'accounts'],
      previousAllowedFields: ['docs', 'tickets', 'deals'],
    };
    expect(linesOf(details, {}, 'course')).toEqual([
      'May read: job role, teams, skills to work on, accounts',
      'Could read before: documents, support tickets, deals',
    ]);
    expect(linesOf({ allowedFields: ['role'], previousAllowedFields: [] }, {}, 'course')).toEqual([
      'May read: job role',
      'Could read before: nothing',
    ]);
  });

  it('does not repeat the name a deletion kept, which stands beside it already', () => {
    expect(linesOf({ name: 'Field sales' }, {}, 'unit')).toEqual([]);
  });

  it('shows a detail this build does not know by its own name', () => {
    expect(linesOf({ constructor: 'a', scope: ['b', 'c'] })).toEqual([
      'constructor: a',
      'scope: b, c',
    ]);
  });

  it('counts what changed in the modules, and leaves the zeros out', () => {
    const none = {
      itemsAdded: '0',
      itemsChanged: '0',
      itemsRemoved: '0',
      modulesAdded: '0',
      modulesChanged: '0',
      modulesRemoved: '0',
    };
    expect(linesOf({ ...none, modulesAdded: '1', itemsAdded: '1' }, {}, 'course')).toEqual([
      '1 module and 1 item added',
    ]);
    expect(
      linesOf({ ...none, modulesChanged: '2', itemsAdded: '3', itemsRemoved: '1' }, {}, 'course'),
    ).toEqual(['3 items added', '2 modules changed', '1 item removed']);
    expect(linesOf(none, {}, 'course')).toEqual([]);
  });

  it.each([
    ['12', '1', ['12 people added', '1 person was already here']],
    ['1', '0', ['1 person added']],
    ['0', '3', ['3 people were already here']],
  ])('counts the people of a file (%s new, %s known)', (added, existing, said) => {
    expect(linesOf({ added, existing }, {}, 'organisation')).toEqual(said);
  });

  it('says which package was added', () => {
    expect(linesOf({ version: '2', scormVersion: '2004' }, {}, 'course')).toEqual([
      'Package version 2',
      'SCORM 2004',
    ]);
    expect(linesOf({ itemId: ID, version: '1' }, {}, 'course')).toEqual([
      'For one item of the course',
      'Package version 1',
    ]);
  });

  it.each([
    [
      'library_item',
      ['title', 'description', 'content', 'thumbnail'],
      'name, description, content, picture',
    ],
    ['learning_path', ['title', 'description'], 'name, description'],
    [
      'organisation',
      ['enabled', 'chatgpt', 'claude'],
      'access for the organization, ChatGPT, Claude',
    ],
    ['person', ['invite'], 'invitation'],
  ])('says what changed about a %s in its own words', (type, changed, said) => {
    expect(linesOf({ changed }, {}, type)).toEqual([`Changed: ${said}`]);
  });

  it('shows no stored name of a detail for any kind of change the contract lists', () => {
    expect(Object.keys(STORED).sort()).toEqual([...AUDIT_ACTIONS].sort());
    const raw = Object.entries(STORED).flatMap(([action, [type, details]]) =>
      linesOf(details, {}, type)
        .filter((line) => RAW.test(line))
        .map((line) => `${action}: ${line}`),
    );
    expect(raw).toEqual([]);
  });
});
