import { describe, expect, it } from 'vitest';
import { CMI5_EXTENSIONS } from '../../vocabulary.js';
import { cmi5ActivityId } from '../activity-ids.js';
import { checkCmi5Actor, sameCmi5Actor } from '../actor.js';
import { buildCmi5LaunchData } from '../launch-data.js';
import { buildCmi5LaunchUrl, type Cmi5LaunchUrlInput } from '../launch-url.js';

const BASE = 'https://lms.example.org/cmi5/org-7/course-12';
const ACTOR = {
  objectType: 'Agent' as const,
  account: { homePage: 'https://lms.example.org', name: 'learner-4410' },
};
const REGISTRATION = '760e3480-ba55-4991-94b0-01820dbd23a2';
const ACTIVITY = `${BASE}/au/intro`;

function launchInput(overrides: Partial<Cmi5LaunchUrlInput> = {}): Cmi5LaunchUrlInput {
  return {
    auUrl: 'https://content.example.org/rocks/start.html',
    endpoint: 'https://lms.example.org/xapi/',
    fetch: 'https://lms.example.org/cmi5/fetch/abc',
    actor: ACTOR,
    registration: REGISTRATION,
    activityId: ACTIVITY,
    ...overrides,
  };
}

function parameters(url: string): URLSearchParams {
  return new URL(url).searchParams;
}

describe('cmi5ActivityId (8.1.5, 9.4)', () => {
  it('builds a stable id under the base for an AU, a block and the course', () => {
    expect(cmi5ActivityId({ base: BASE, publisherId: 'intro' })).toBe(`${BASE}/au/intro`);
    expect(cmi5ActivityId({ base: `${BASE}/`, publisherId: 'intro' })).toBe(`${BASE}/au/intro`);
    expect(cmi5ActivityId({ base: BASE, publisherId: 'b1', kind: 'block' })).toBe(
      `${BASE}/block/b1`,
    );
    expect(cmi5ActivityId({ base: BASE, publisherId: 'c', kind: 'course' })).toBe(
      `${BASE}/course/c`,
    );
  });

  it('encodes the publisher id so it cannot change the path (8.1.5: never the publisher id)', () => {
    const id = cmi5ActivityId({ base: BASE, publisherId: 'https://pub.example/au/1?x=1#y' });
    expect(id).toBe(`${BASE}/au/https%3A%2F%2Fpub.example%2Fau%2F1%3Fx%3D1%23y`);
    expect(id).not.toBe('https://pub.example/au/1?x=1#y');
  });

  it('refuses a base that is not an absolute IRI, or one with a query or fragment', () => {
    for (const base of ['', 'lms/cmi5', 'https://lms.example.org/a?b=1', 'https://x/a#b']) {
      expect(() => cmi5ActivityId({ base, publisherId: 'intro' }), base).toThrow(/base/);
    }
    expect(() => cmi5ActivityId({ base: BASE, publisherId: '' })).toThrow(/publisher id/);
  });

  it('never equals the publisher id, even one under the base (8.1.5)', () => {
    for (const publisherId of ['https://p.example/au/x', 'https://p.example/au/au/x', 'x']) {
      for (const base of ['https://p.example', 'https://p.example/au']) {
        expect(cmi5ActivityId({ base, publisherId })).not.toBe(publisherId);
      }
    }
  });
});

describe('the launch actor (8.1.3, 9.2)', () => {
  it('accepts an Agent with only an account', () => {
    expect(checkCmi5Actor(ACTOR)).toBeUndefined();
  });

  it('refuses a Group, an Agent without an account, another identifier, or a name (8.1.3: no PII)', () => {
    expect(checkCmi5Actor({ ...ACTOR, objectType: 'Group' })).toMatch(/Agent/);
    expect(checkCmi5Actor({ objectType: 'Agent' })).toMatch(/must have an account/);
    expect(checkCmi5Actor({ objectType: 'Agent', mbox: 'mailto:a@example.org' })).toMatch(
      /must have an account/,
    );
    expect(checkCmi5Actor({ ...ACTOR, mbox: 'mailto:a@example.org' })).toMatch(/only/);
    expect(checkCmi5Actor({ ...ACTOR, name: 'Ada' })).toMatch(/only/);
    expect(checkCmi5Actor({ ...ACTOR, account: { homePage: 'lms', name: 'x' } })).toMatch(
      /homePage/,
    );
    expect(
      checkCmi5Actor({ ...ACTOR, account: { homePage: ACTOR.account.homePage, name: '' } }),
    ).toMatch(/name/);
    expect(checkCmi5Actor(null)).toMatch(/object/);
  });

  it('compares actors by account; objectType may be left out and a name is ignored', () => {
    expect(sameCmi5Actor({ account: { ...ACTOR.account } }, ACTOR)).toBe(true);
    expect(sameCmi5Actor({ ...ACTOR, name: 'Ada' }, ACTOR)).toBe(true);
    expect(sameCmi5Actor({ ...ACTOR, account: { ...ACTOR.account, name: 'other' } }, ACTOR)).toBe(
      false,
    );
    expect(sameCmi5Actor({ ...ACTOR, objectType: 'Group' }, ACTOR)).toBe(false);
    expect(sameCmi5Actor({ ...ACTOR, mbox: 'mailto:a@example.org' }, ACTOR)).toBe(false);
    expect(sameCmi5Actor('nope', ACTOR)).toBe(false);
  });
});

describe('sameCmi5Actor (9.2)', () => {
  it('needs both the homePage and the name to match', () => {
    const { homePage, name } = ACTOR.account;
    expect(sameCmi5Actor({ account: { homePage, name } }, ACTOR)).toBe(true);
    expect(sameCmi5Actor({ account: { homePage: 'https://other.example.org', name } }, ACTOR)).toBe(
      false,
    );
    expect(sameCmi5Actor({ account: { homePage, name: 'learner-1' } }, ACTOR)).toBe(false);
  });
});

describe('buildCmi5LaunchUrl (8.1)', () => {
  it('appends the five names, each URL-encoded, and nothing else', () => {
    const url = buildCmi5LaunchUrl(launchInput());
    const query = parameters(url);
    expect([...query.keys()]).toEqual(['endpoint', 'fetch', 'actor', 'registration', 'activityId']);
    expect(query.get('endpoint')).toBe('https://lms.example.org/xapi/');
    expect(query.get('fetch')).toBe('https://lms.example.org/cmi5/fetch/abc');
    expect(JSON.parse(query.get('actor') ?? '')).toEqual(ACTOR);
    expect(query.get('registration')).toBe(REGISTRATION);
    expect(query.get('activityId')).toBe(ACTIVITY);
    expect(url).not.toMatch(/[{}" ]/);
    expect(
      url.startsWith('https://content.example.org/rocks/start.html?endpoint=https%3A%2F%2F'),
    ).toBe(true);
  });

  it('keeps the AU url query and fragment (13.1.4)', () => {
    const url = buildCmi5LaunchUrl(launchInput({ auUrl: 'https://c.example/s.html?lang=fr#top' }));
    expect(url.startsWith('https://c.example/s.html?lang=fr&endpoint=')).toBe(true);
    expect(url.endsWith('#top')).toBe(true);
    expect(parameters(url).get('lang')).toBe('fr');
    const trailing = buildCmi5LaunchUrl(launchInput({ auUrl: 'https://c.example/s.html?' }));
    expect(trailing.startsWith('https://c.example/s.html?endpoint=')).toBe(true);
  });

  it('writes only the account of the actor, whatever else the object holds', () => {
    const actor = {
      ...ACTOR,
      account: { name: 'learner-4410', homePage: 'https://lms.example.org' },
    };
    const query = parameters(buildCmi5LaunchUrl(launchInput({ actor })));
    expect(query.get('actor')).toBe(JSON.stringify(ACTOR));
  });

  it('refuses an AU url whose query uses a cmi5 name (8.1: names MUST NOT collide)', () => {
    expect(() =>
      buildCmi5LaunchUrl(launchInput({ auUrl: 'https://c.example/s.html?actor=me' })),
    ).toThrow(/actor/);
  });

  it('refuses inputs outside their value spaces (8.1.1-8.1.5)', () => {
    expect(() => buildCmi5LaunchUrl(launchInput({ auUrl: 'start.html' }))).toThrow(/AU url/);
    expect(() => buildCmi5LaunchUrl(launchInput({ endpoint: 'ftp://lms.example/' }))).toThrow(
      /endpoint/,
    );
    expect(() => buildCmi5LaunchUrl(launchInput({ fetch: '/fetch' }))).toThrow(/fetch/);
    expect(() => buildCmi5LaunchUrl(launchInput({ registration: 'reg-1' }))).toThrow(
      /registration/,
    );
    expect(() => buildCmi5LaunchUrl(launchInput({ activityId: 'intro' }))).toThrow(/activityId/);
    expect(() =>
      buildCmi5LaunchUrl(launchInput({ actor: { ...ACTOR, name: 'Ada' } as typeof ACTOR })),
    ).toThrow(/actor/);
  });
});

describe('buildCmi5LaunchData (10.1, 10.2)', () => {
  const input = {
    activityId: ACTIVITY,
    actor: ACTOR,
    registration: REGISTRATION,
    sessionId: 'session-1',
    publisherId: 'intro',
    launchMode: 'Normal' as const,
    moveOn: 'CompletedAndPassed' as const,
  };

  it('targets the LMS.LaunchData state document of the launch (10.1)', () => {
    const data = buildCmi5LaunchData(input);
    expect(data.stateId).toBe('LMS.LaunchData');
    expect(data.activityId).toBe(ACTIVITY);
    expect(data.agent).toEqual(ACTOR);
    expect(data.registration).toBe(REGISTRATION);
  });

  it('writes the contextTemplate with the session id and the publisher id grouping (10.2.1, 9.6.2.3, 9.6.3.1)', () => {
    const { document } = buildCmi5LaunchData(input);
    expect(document).toEqual({
      contextTemplate: {
        registration: REGISTRATION,
        contextActivities: { grouping: [{ id: 'intro' }] },
        extensions: { [CMI5_EXTENSIONS.sessionId]: 'session-1' },
      },
      launchMode: 'Normal',
      moveOn: 'CompletedAndPassed',
    });
  });

  it('adds masteryScore, launchParameters, returnURL and entitlementKey when given (10.2.3-10.2.7)', () => {
    const { document } = buildCmi5LaunchData({
      ...input,
      masteryScore: 0.75,
      launchParameters: '{"level":2}',
      returnURL: 'https://lms.example.org/courses/12',
      entitlementKey: { courseStructure: 'rocks-2026', alternate: 'seat-9' },
    });
    expect(document.masteryScore).toBe(0.75);
    expect(document.launchParameters).toBe('{"level":2}');
    expect(document.returnURL).toBe('https://lms.example.org/courses/12');
    expect(document.entitlementKey).toEqual({
      courseStructure: 'rocks-2026',
      alternate: 'seat-9',
    });
  });

  it('keeps an empty launchParameters string and leaves out an absent one', () => {
    expect(buildCmi5LaunchData({ ...input, launchParameters: '' }).document.launchParameters).toBe(
      '',
    );
    expect(buildCmi5LaunchData({ ...input, launchParameters: null }).document).not.toHaveProperty(
      'launchParameters',
    );
  });

  it('rounds a masteryScore to four decimal places (10.2.4: the LMS MAY write another value)', () => {
    expect(buildCmi5LaunchData({ ...input, masteryScore: 0.123456 }).document.masteryScore).toBe(
      0.1235,
    );
    expect(buildCmi5LaunchData({ ...input, masteryScore: 1 }).document.masteryScore).toBe(1);
  });

  it('refuses values outside the value spaces of 10.2', () => {
    expect(() => buildCmi5LaunchData({ ...input, masteryScore: 1.5 })).toThrow(/masteryScore/);
    expect(() => buildCmi5LaunchData({ ...input, masteryScore: Number.NaN })).toThrow(
      /masteryScore/,
    );
    expect(() =>
      buildCmi5LaunchData({ ...input, launchMode: 'Preview' as unknown as 'Normal' }),
    ).toThrow(/launchMode/);
    expect(() =>
      buildCmi5LaunchData({ ...input, moveOn: 'passed' as unknown as 'Passed' }),
    ).toThrow(/moveOn/);
    expect(() => buildCmi5LaunchData({ ...input, sessionId: '' })).toThrow(/session id/);
    expect(() => buildCmi5LaunchData({ ...input, publisherId: '' })).toThrow(/publisher id/);
    expect(() => buildCmi5LaunchData({ ...input, returnURL: 'courses/12' })).toThrow(/returnURL/);
    for (const returnURL of ['javascript:alert(1)', 'data:text/html,hi']) {
      expect(() => buildCmi5LaunchData({ ...input, returnURL }), returnURL).toThrow(/returnURL/);
    }
    const mailbox = { objectType: 'Agent', mbox: 'mailto:learner@example.org' };
    expect(() =>
      buildCmi5LaunchData({ ...input, actor: mailbox as unknown as typeof ACTOR }),
    ).toThrow(/account/);
    expect(() => buildCmi5LaunchData({ ...input, registration: 'r' })).toThrow(/registration/);
    expect(() => buildCmi5LaunchData({ ...input, activityId: 'intro' })).toThrow(/activityId/);
    expect(() =>
      buildCmi5LaunchData({ ...input, entitlementKey: { courseStructure: '' } }),
    ).toThrow(/entitlementKey/);
  });

  it('does not share objects with its input', () => {
    const actor = { ...ACTOR, account: { ...ACTOR.account } };
    const data = buildCmi5LaunchData({ ...input, actor });
    actor.account.name = 'changed';
    expect(data.agent.account.name).toBe('learner-4410');
  });
});
