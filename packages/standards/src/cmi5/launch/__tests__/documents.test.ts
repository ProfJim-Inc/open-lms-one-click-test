import { describe, expect, it } from 'vitest';
import { type Cmi5DocumentRequest, checkCmi5DocumentAccess } from '../documents.js';
import {
  checkCmi5LearnerPreferences,
  defaultCmi5LearnerPreferences,
} from '../learner-preferences.js';

const ACTOR = {
  objectType: 'Agent' as const,
  account: { homePage: 'https://lms.example.org', name: 'learner-4410' },
};
const SCOPE = {
  activityId: 'https://lms.example.org/cmi5/c/au/intro',
  actor: ACTOR,
  registration: '760e3480-ba55-4991-94b0-01820dbd23a2',
};

function state(overrides: Partial<Cmi5DocumentRequest> = {}): Cmi5DocumentRequest {
  return {
    resource: 'state',
    method: 'PUT',
    activityId: SCOPE.activityId,
    agent: ACTOR,
    registration: SCOPE.registration,
    stateId: 'bookmark',
    ...overrides,
  };
}

describe('checkCmi5LearnerPreferences (11.0, 11.1, 11.2)', () => {
  it('reads a comma-separated list of language tags in order, and the audio preference', () => {
    expect(
      checkCmi5LearnerPreferences({
        languagePreference: 'en-US,fr-FR, fr-BE',
        audioPreference: 'off',
      }),
    ).toEqual({ ok: true, languages: ['en-US', 'fr-FR', 'fr-BE'], audio: 'off' });
    expect(checkCmi5LearnerPreferences({ languagePreference: '', audioPreference: 'on' })).toEqual({
      ok: true,
      languages: [],
      audio: 'on',
    });
  });

  it('refuses a document that is not an object or lacks either property (11.0)', () => {
    expect(checkCmi5LearnerPreferences([])).toMatchObject({ ok: false });
    expect(checkCmi5LearnerPreferences({ audioPreference: 'on' })).toMatchObject({ ok: false });
    expect(checkCmi5LearnerPreferences({ languagePreference: 'en' })).toMatchObject({ ok: false });
  });

  it('says what is wrong with each property', () => {
    for (const document of [null, 'en', []]) {
      expect(checkCmi5LearnerPreferences(document)).toEqual({
        ok: false,
        problems: [expect.stringMatching(/JSON object/)],
      });
    }
    expect(
      checkCmi5LearnerPreferences({ languagePreference: 'en', audioPreference: 'mute' }),
    ).toEqual({ ok: false, problems: [expect.stringMatching(/audioPreference/)] });
  });

  it('refuses a list with a tag that is not RFC 5646, or an empty item (11.1)', () => {
    for (const languagePreference of ['en_US', 'en,,fr', 'en,', 'english language', 7]) {
      const result = checkCmi5LearnerPreferences({ languagePreference, audioPreference: 'on' });
      expect(result, String(languagePreference)).toMatchObject({ ok: false });
    }
  });

  it('refuses an audio preference other than on or off (11.2)', () => {
    for (const audioPreference of ['ON', 'mute', '', true]) {
      const result = checkCmi5LearnerPreferences({ languagePreference: 'en', audioPreference });
      expect(result, String(audioPreference)).toMatchObject({ ok: false });
    }
  });

  it('builds the document the LMS writes', () => {
    expect(defaultCmi5LearnerPreferences({ languages: ['fr-CA', 'en'], audio: 'off' })).toEqual({
      languagePreference: 'fr-CA,en',
      audioPreference: 'off',
    });
    expect(defaultCmi5LearnerPreferences({})).toEqual({
      languagePreference: '',
      audioPreference: 'on',
    });
    expect(() => defaultCmi5LearnerPreferences({ languages: ['en_GB'] })).toThrow(/language/);
  });
});

describe('checkCmi5DocumentAccess (10.1, 10.2.1, 11.0)', () => {
  it('lets the AU read and write its own state documents', () => {
    for (const method of ['GET', 'HEAD', 'PUT', 'POST', 'DELETE', 'put']) {
      expect(checkCmi5DocumentAccess(state({ method }), SCOPE), method).toEqual({ ok: true });
    }
    expect(checkCmi5DocumentAccess(state({ registration: undefined }), SCOPE)).toEqual({
      ok: true,
    });
    expect(
      checkCmi5DocumentAccess(state({ agent: { account: { ...ACTOR.account } } }), SCOPE),
    ).toEqual({ ok: true });
  });

  it('refuses state of another learner, activity or registration (10.1)', () => {
    const other = { ...ACTOR, account: { ...ACTOR.account, name: 'learner-9' } };
    expect(checkCmi5DocumentAccess(state({ agent: other }), SCOPE)).toMatchObject({
      ok: false,
      status: 403,
      reason: 'other-agent',
    });
    expect(
      checkCmi5DocumentAccess(
        state({ activityId: 'https://lms.example.org/cmi5/c/au/quiz' }),
        SCOPE,
      ),
    ).toMatchObject({ ok: false, reason: 'other-activity' });
    expect(
      checkCmi5DocumentAccess(
        state({ registration: '00000000-0000-4000-8000-000000000000' }),
        SCOPE,
      ),
    ).toMatchObject({ ok: false, reason: 'other-registration' });
  });

  it('keeps LMS.LaunchData read-only for the AU (10.2.1: MUST NOT modify or delete)', () => {
    for (const method of ['GET', 'HEAD']) {
      expect(checkCmi5DocumentAccess(state({ method, stateId: 'LMS.LaunchData' }), SCOPE)).toEqual({
        ok: true,
      });
    }
    for (const method of ['PUT', 'POST', 'DELETE']) {
      expect(
        checkCmi5DocumentAccess(state({ method, stateId: 'LMS.LaunchData' }), SCOPE),
        method,
      ).toMatchObject({ ok: false, status: 403, reason: 'launch-data-read-only' });
    }
  });

  it('refuses deleting every state document at once, which would take LMS.LaunchData with it', () => {
    expect(
      checkCmi5DocumentAccess(state({ method: 'DELETE', stateId: undefined }), SCOPE),
    ).toMatchObject({ ok: false, reason: 'launch-data-read-only' });
    expect(checkCmi5DocumentAccess(state({ method: 'GET', stateId: undefined }), SCOPE)).toEqual({
      ok: true,
    });
  });

  it('scopes agent profile documents to the launch actor (11.0)', () => {
    const profile: Cmi5DocumentRequest = {
      resource: 'agentProfile',
      method: 'PUT',
      agent: ACTOR,
      profileId: 'cmi5LearnerPreferences',
    };
    expect(checkCmi5DocumentAccess(profile, SCOPE)).toEqual({ ok: true });
    expect(
      checkCmi5DocumentAccess({ ...profile, agent: { mbox: 'mailto:a@example.org' } }, SCOPE),
    ).toMatchObject({ ok: false, reason: 'other-agent' });
  });

  it('refuses a request for an unsupported resource or method', () => {
    expect(checkCmi5DocumentAccess(state({ method: 'PATCH' }), SCOPE)).toMatchObject({
      ok: false,
      status: 405,
    });
  });
});
