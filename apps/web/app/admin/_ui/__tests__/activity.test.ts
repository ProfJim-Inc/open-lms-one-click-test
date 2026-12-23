// @vitest-environment node
import { AUDIT_ACTIONS, type AuditEvent } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { toActivity } from '../activity';

const PERSON = {
  type: 'person',
  id: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
  status: 'active',
} as const;
const event = (extra: Partial<AuditEvent> = {}): AuditEvent => ({
  id: '0c1d7e2b-6c0a-4e59-b0a4-1f2a3b4c5d66',
  at: '2026-12-22T09:00:00.000000Z',
  action: 'person.created',
  actor: { ...PERSON, name: 'Asha Rao' },
  subject: { ...PERSON, name: 'Li Wei' },
  details: {},
  requestId: null,
  ...extra,
});
const sentence = (given: AuditEvent): string => {
  const { who, did, to, after } = toActivity(given);
  return [who, did, to, after].filter(Boolean).join(' ');
};

describe('an audit record as a sentence', () => {
  it('says who did what to whom', () => {
    expect(sentence(event())).toBe('Asha Rao added Li Wei');
  });

  it('says a person changed their own account, not their name twice', () => {
    const own = { action: 'person.updated', subject: { ...PERSON, name: 'Asha Rao' } };
    expect(sentence(event(own))).toBe('Asha Rao changed the details of their own account');
    const another = { ...own, subject: { ...PERSON, id: 'another', name: 'Asha Rao' } };
    expect(sentence(event(another))).toBe('Asha Rao changed the details of Asha Rao');
  });

  it('says who completed setup without needing the organisation name', () => {
    const subject = { ...PERSON, type: 'organisation', name: null };
    expect(sentence(event({ action: 'organisation.setup_completed', subject }))).toBe(
      'Asha Rao completed setup for this organisation',
    );
  });

  it.each([
    ['role.given', 'Asha Rao gave Li Wei the Manager role'],
    ['role.removed', 'Asha Rao removed Li Wei from the Manager role'],
  ])('names the role for %s', (action, expected) => {
    expect(sentence(event({ action, details: { role: 'manager' } }))).toBe(expected);
  });

  it.each([
    ['unit.role_given', 'Asha Rao gave Li Wei the Manager role in a team'],
    ['unit.role_removed', 'Asha Rao removed Li Wei from the Manager role in a team'],
  ])('says a role in a team is in a team for %s', (action, expected) => {
    const details = { role: 'manager', unitId: '7a1b2c3d-0000-4000-8000-000000000001' };
    expect(sentence(event({ action, details }))).toBe(expected);
  });

  it.each([
    ['unit.member_added', 'Asha Rao added Li Wei to a team'],
    ['unit.member_removed', 'Asha Rao removed Li Wei from a team'],
  ])('says a person joined or left a team, not the organisation, for %s', (action, expected) => {
    const details = { unitId: '7a1b2c3d-0000-4000-8000-000000000001' };
    expect(sentence(event({ action, details }))).toBe(expected);
  });

  it.each([
    ['unit.created', 'Sales', 'Asha Rao created the team or division Sales'],
    ['unit.updated', 'Sales', 'Asha Rao changed the team or division Sales'],
    ['unit.deleted', null, 'Asha Rao deleted a team or division'],
  ])('names the team or division a change is about (%s)', (action, name, expected) => {
    const subject = { ...PERSON, type: 'unit', name };
    expect(sentence(event({ action, subject }))).toBe(expected);
  });

  it.each([
    ['group_role_mapping.created', 'Asha Rao gave the sign-in group /Engineering the Manager role'],
    ['group_role_mapping.updated', 'Asha Rao changed the role of the sign-in group /Engineering'],
    ['group_role_mapping.deleted', 'Asha Rao removed the role of the sign-in group /Engineering'],
  ])('names the sign-in group a role mapping is for (%s)', (action, expected) => {
    const subject = { ...PERSON, type: 'group_role_mapping', name: '/Engineering' };
    const details = { groupPath: '/Engineering', role: 'manager' };
    expect(sentence(event({ action, subject, details }))).toBe(expected);
  });

  it.each([['/Engineering'], [['/Engineering']]])(
    'names a role mapping that is gone by the group in its record (%j)',
    (groupPath) => {
      const subject = { ...PERSON, type: 'group_role_mapping', name: null };
      const gone = event({
        action: 'group_role_mapping.deleted',
        subject,
        details: { groupPath },
      });
      expect(sentence(gone)).toBe('Asha Rao removed the role of the sign-in group /Engineering');
    },
  );

  it.each([
    ['7a1b2c3d-0000-4000-8000-000000000001', 'the Manager role in a team'],
    ['organisation', 'the Manager role'],
  ])('says a role mapping is for a team only when it is (%s)', (orgUnitId, role) => {
    const subject = { ...PERSON, type: 'group_role_mapping', name: '/Engineering' };
    const details = { role: 'manager', orgUnitId };
    expect(sentence(event({ action: 'group_role_mapping.created', subject, details }))).toBe(
      `Asha Rao gave the sign-in group /Engineering ${role}`,
    );
  });

  it('has words for a role mapping that is gone with no group in its record', () => {
    const subject = { ...PERSON, type: 'group_role_mapping', name: null };
    expect(sentence(event({ action: 'group_role_mapping.deleted', subject }))).toBe(
      'Asha Rao removed the role of a sign-in group',
    );
  });

  it('does not repeat a role name this build does not know', () => {
    const given = event({ action: 'role.given', details: { role: 'librarian' } });
    expect(sentence(given)).toBe('Asha Rao gave Li Wei a role');
  });

  it('has words for every kind of change the contract lists', () => {
    const wordless = AUDIT_ACTIONS.filter((action) =>
      sentence(event({ action })).includes('made a change'),
    );
    expect(wordless).toEqual([]);
  });

  it.each([
    ['hubspot', 'Asha Rao disconnected the LMS from HubSpot'],
    ['google_calendar', 'Asha Rao disconnected the LMS from Google Calendar'],
    ['newer_one', 'Asha Rao disconnected the LMS from newer_one'],
  ])('names the provider %s after its connector is gone', (provider, expected) => {
    const subject = { ...PERSON, type: 'connector', name: null };
    const action = 'connector.disconnected';
    expect(sentence(event({ action, subject, details: { provider } }))).toBe(expected);
  });

  it.each(['course.archived', 'constructor'])('still reads well for an unknown %s', (action) => {
    expect(sentence(event({ action }))).toBe('Asha Rao made a change to Li Wei');
  });

  it.each([
    ['registered', 'Practice coach', 'Asha Rao added the outside tool Practice coach'],
    ['changed', 'Practice coach', 'Asha Rao changed the outside tool Practice coach'],
    ['removed', 'Practice coach', 'Asha Rao removed the outside tool Practice coach'],
    ['removed', null, 'Asha Rao removed an outside tool'],
  ])('names the outside tool that is %s (%s)', (change, name, expected) => {
    const subject = { ...PERSON, type: 'lti_tool', name };
    expect(sentence(event({ action: `lti_tool.${change}`, subject }))).toBe(expected);
  });

  it('says what a replaced signing key is for, as it has no name', () => {
    const subject = { ...PERSON, type: 'lti_platform_key', name: null };
    expect(sentence(event({ action: 'lti_key.rotated', subject }))).toBe(
      'Asha Rao replaced the key that signs launches of outside tools',
    );
  });

  it('says so when nobody is recorded, or the directory did it', () => {
    const directory = { ...PERSON, type: 'scim_token', name: null };
    expect(sentence(event({ actor: null }))).toBe('Someone added Li Wei');
    expect(sentence(event({ actor: directory }))).toBe('Your directory added Li Wei');
  });

  it.each([
    ['role.given', 'Your sign-in groups gave Li Wei the Creator role'],
    ['role.removed', 'Your sign-in groups removed Li Wei from the Creator role'],
  ])('says that a sign-in group changed the role for %s', (action, expected) => {
    const details = { role: 'author', mappingId: '7a1b2c3d-0000-4000-8000-000000000002' };
    expect(sentence(event({ action, details, actor: null }))).toBe(expected);
  });

  it.each([
    ['Safety basics', 'Asha Rao added an enrolment rule to Safety basics'],
    [null, 'Asha Rao added an enrolment rule to a course (deleted since)'],
  ])('names the course an enrolment rule is for (%s)', (name, expected) => {
    const status = name === null ? 'deleted' : 'active';
    const subject = { ...PERSON, type: 'course', name, status } as const;
    expect(sentence(event({ action: 'enrolment_rule.created', subject }))).toBe(expected);
  });

  it.each([
    ['learning_path.assigned', 'New managers', 'Asha Rao assigned the learning path New managers'],
    ['learning_path.deleted', null, 'Asha Rao deleted a learning path'],
  ])('names the learning path for %s', (action, name, expected) => {
    const subject = { ...PERSON, type: 'learning_path', name };
    expect(sentence(event({ action, subject }))).toBe(expected);
  });

  it.each([
    ['video_upload.started', 'Asha Rao started to upload the video ladders.mp4'],
    ['video_upload.cancelled', 'Asha Rao cancelled the upload of the video ladders.mp4'],
    ['video_upload.refused', 'Asha Rao could not upload the video ladders.mp4'],
  ])('names the file an upload is for (%s)', (action, expected) => {
    const subject = { ...PERSON, type: 'video', name: 'ladders.mp4' };
    expect(sentence(event({ action, subject }))).toBe(expected);
  });

  it.each([
    ['course.video_attached', 'Asha Rao added a video file to Using a ladder'],
    ['course.video_detached', 'Asha Rao removed the video file from Using a ladder'],
  ])('names the course whose video file changed (%s)', (action, expected) => {
    const subject = { ...PERSON, type: 'course', name: 'Using a ladder' };
    expect(sentence(event({ action, subject }))).toBe(expected);
  });

  it('has words for an upload that is gone', () => {
    const subject = { ...PERSON, type: 'video', name: null };
    expect(sentence(event({ action: 'video_upload.cancelled', subject }))).toBe(
      'Asha Rao cancelled the upload of a video',
    );
  });

  it.each([
    ['course.created', 'Asha Rao created Safety basics'],
    ['course.updated', 'Asha Rao changed Safety basics'],
    ['course.published', 'Asha Rao published Safety basics'],
    ['course.unpublished', 'Asha Rao unpublished Safety basics'],
    ['course.scorm_package_added', 'Asha Rao added a SCORM package to Safety basics'],
    ['course.cmi5_package_added', 'Asha Rao added a cmi5 package to Safety basics'],
    ['course.modules_changed', 'Asha Rao changed the modules of Safety basics'],
  ])('names the course that was changed (%s)', (action, expected) => {
    const subject = { ...PERSON, type: 'course', name: 'Safety basics' };
    expect(sentence(event({ action, subject }))).toBe(expected);
  });

  it('says that a course is gone', () => {
    const subject = { ...PERSON, type: 'course', name: null };
    expect(sentence(event({ action: 'course.deleted', subject }))).toBe(
      'Asha Rao deleted a course',
    );
  });

  it.each([
    ['library_item.created', 'Asha Rao added Welcome video to the library'],
    ['library_item.updated', 'Asha Rao changed Welcome video in the library'],
    ['library_item.archived', 'Asha Rao archived Welcome video in the library'],
    ['library_item.restored', 'Asha Rao restored Welcome video in the library'],
  ])('names the library item (%s)', (action, expected) => {
    const subject = { ...PERSON, type: 'library_item', name: 'Welcome video' };
    expect(sentence(event({ action, subject }))).toBe(expected);
  });

  it('names the coach whose access to learner data changed', () => {
    const subject = { ...PERSON, type: 'course', name: 'Discovery call coach' };
    expect(sentence(event({ action: 'context_policy.updated', subject }))).toBe(
      'Asha Rao changed what learner data is shared with Discovery call coach',
    );
  });

  it('has words for a person whose name is gone', () => {
    const subject = { ...PERSON, name: null, status: 'deleted' as const };
    expect(sentence(event({ action: 'person.removed', subject }))).toBe(
      'Asha Rao removed a person',
    );
  });

  it.each([
    ['learning_path', 'learning_path.created', 'created a learning path (deleted since)'],
    ['learning_path', 'learning_path.updated', 'changed a learning path (deleted since)'],
    ['learning_path', 'learning_path.assigned', 'assigned a learning path (deleted since)'],
    ['group', 'group.created', 'created a group (deleted since)'],
    ['group', 'group.members_added', 'added people to a group (deleted since)'],
    ['group', 'group.deleted', 'deleted a group'],
    ['unit', 'unit.updated', 'changed a team or division (deleted since)'],
    ['course', 'course.published', 'published a course (deleted since)'],
    ['video', 'video_upload.started', 'started to upload a video (deleted since)'],
    ['video', 'video_upload.refused', 'could not upload a video'],
    ['lti_tool', 'lti_tool.registered', 'added an outside tool (deleted since)'],
    ['scim_token', 'scim_token.created', 'created a directory key (deleted since)'],
    ['library_item', 'library_item.created', 'added an item (deleted since) to the library'],
    ['person', 'role.given', 'gave a person (deleted since) the Manager role'],
    ['group_role_mapping', 'group_role_mapping.created', 'gave a sign-in group the Manager role'],
  ])('says what a %s without a name was (%s)', (type, action, expected) => {
    const subject = { ...PERSON, type, name: null, status: 'deleted' as const };
    expect(sentence(event({ action, subject, details: { role: 'manager' } }))).toBe(
      `Asha Rao ${expected}`,
    );
  });

  it('does not call a directory key deleted because it has no label', () => {
    const subject = { ...PERSON, type: 'scim_token', name: null };
    expect(sentence(event({ action: 'scim_token.created', subject }))).toBe(
      'Asha Rao created a directory key',
    );
  });

  it('has words for a kind this build cannot look up', () => {
    const subject = { ...PERSON, type: 'newer_kind', name: null, status: 'unknown' as const };
    expect(sentence(event({ action: 'newer_kind.created', subject }))).toBe(
      'Asha Rao made a change to something',
    );
  });

  it.each([
    ['unit', 'unit.created', 'created the team or division Sales (deleted since)'],
    ['unit', 'unit.deleted', 'deleted the team or division Sales'],
    ['course', 'course.published', 'published Sales (deleted since)'],
    ['learning_path', 'learning_path.deleted', 'deleted the learning path Sales'],
    ['group', 'group.members_added', 'added people to the group Sales (deleted since)'],
  ])('names a deleted %s that kept its name (%s)', (type, action, expected) => {
    const subject = { ...PERSON, type, name: 'Sales', status: 'deleted' as const };
    expect(sentence(event({ action, subject }))).toBe(`Asha Rao ${expected}`);
  });

  it('does not say a company system is deleted when only the connection is', () => {
    const subject = { ...PERSON, type: 'connector', name: null, status: 'deleted' as const };
    const details = { provider: 'hubspot' };
    expect(sentence(event({ action: 'connector.connected', subject, details }))).toBe(
      'Asha Rao connected the LMS to HubSpot',
    );
  });

  it.each([
    ['enrolment.added', 'Asha Rao enrolled Li Wei in Fire safety'],
    ['enrolment.removed', 'Asha Rao took back the enrollment of Li Wei in Fire safety'],
  ])('says who was enrolled by hand, and in which course (%s)', (action, expected) => {
    const within = { ...PERSON, type: 'course', name: 'Fire safety' };
    const details = { courseId: within.id };
    expect(sentence(event({ action, details, within }))).toBe(expected);
  });

  it('has words for the course of an enrollment when it is gone', () => {
    const within = { ...PERSON, type: 'course', name: null, status: 'deleted' as const };
    const details = { courseId: within.id };
    expect(sentence(event({ action: 'enrolment.added', details, within }))).toBe(
      'Asha Rao enrolled Li Wei in a deleted course',
    );
  });

  it.each([
    ['group.person_added', 'Sales', 'Asha Rao added Li Wei to the group Sales'],
    ['group.person_removed', 'Sales', 'Asha Rao removed Li Wei from the group Sales'],
    ['group.person_added', null, 'Asha Rao added Li Wei to a group'],
  ])('says which group a person was put in or taken out of (%s, %s)', (action, name, expected) => {
    const within = { ...PERSON, type: 'group', name };
    const details = { groupId: within.id };
    expect(sentence(event({ action, details, within }))).toBe(expected);
  });
});
