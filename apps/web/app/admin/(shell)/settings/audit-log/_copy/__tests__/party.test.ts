import { AUDIT_PARTY_STATUSES, type AuditParty } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { hasPage, partyKind, partyName, partyStatus } from '../party';

const party = (changes: Partial<AuditParty> = {}): AuditParty => ({
  type: 'person',
  id: '11111111-1111-4111-8111-111111111101',
  name: 'Farid Haddad',
  status: 'active',
  ...changes,
});

describe('who a record names', () => {
  it('uses the name the API gives', () => {
    expect(partyName(party())).toBe('Farid Haddad');
    expect(partyName(party({ type: 'connector', name: 'hubspot' }))).toBe('HubSpot');
    expect(partyName(party({ type: 'connector_app', name: 'google_drive' }))).toBe('Google Drive');
  });

  it('recognises the organisation without its name', () => {
    expect(partyName(party({ type: 'organisation', name: null }))).toBe('This organisation');
  });

  it.each([
    ['person', 'A deleted person'],
    ['group', 'A deleted group'],
    ['scim_token', 'A deleted directory connection'],
    ['course', 'A deleted course'],
    ['video', 'A deleted video'],
    ['library_item', 'A deleted library item'],
    ['group_role_mapping', 'A deleted sign-in group rule'],
    ['unit', 'A deleted team or division'],
    ['connector', 'A connector that was removed'],
    ['lti_tool', 'A removed outside tool'],
    ['lti_platform_key', 'The signing key for outside tools'],
    ['ai_provider', 'An AI provider whose key was removed'],
    ['learning_path', 'A deleted learning path'],
    ['certificate', 'Something this version does not know'],
  ])('says what a nameless %s was', (type, words) => {
    expect(partyName(party({ type, name: null, status: 'deleted' }))).toBe(words);
  });

  it('calls a change with no actor the work of the system', () => {
    expect(partyName(null)).toBe('The system');
    expect([partyKind(null), partyStatus(null), hasPage(null)]).toEqual([null, null, false]);
  });

  it('says what it is when it is not a person', () => {
    expect(partyKind(party())).toBeNull();
    expect(partyKind(party({ type: 'group' }))).toBe('Group');
    expect(partyKind(party({ type: 'course' }))).toBe('Course');
    expect(partyKind(party({ type: 'video' }))).toBe('Video');
    expect(partyKind(party({ type: 'library_item' }))).toBe('Library item');
    expect(partyKind(party({ type: 'scim_token' }))).toBe('Directory sync');
    expect(partyKind(party({ type: 'organisation' }))).toBe('Organisation');
    expect(partyKind(party({ type: 'unit' }))).toBe('Team or division');
    expect(partyKind(party({ type: 'lti_tool' }))).toBe('Outside tool');
    expect(partyKind(party({ type: 'learning_path' }))).toBe('Learning path');
  });

  it('says how the party stands today, unless that is active', () => {
    const words = AUDIT_PARTY_STATUSES.map((status) => partyStatus(party({ status }))?.label);
    expect(words).toEqual([
      'Not signed in yet',
      undefined,
      'Deactivated',
      'Removed by directory',
      'Disconnected',
      'Deleted',
      undefined,
    ]);
  });

  it('links only to people who still have a page', () => {
    expect(hasPage(party({ status: 'deactivated' }))).toBe(true);
    expect(hasPage(party({ status: 'removed' }))).toBe(false);
    expect(hasPage(party({ type: 'group' }))).toBe(false);
  });
});
