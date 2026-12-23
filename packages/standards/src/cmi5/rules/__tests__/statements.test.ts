import { describe, expect, it } from 'vitest';
import { CMI5_EXTENSIONS } from '../../vocabulary.js';
import {
  ACTOR,
  IDS,
  RESULTS,
  SECOND,
  T0,
  accept,
  auStatement,
  check,
  codes,
  initialized,
  launch,
  started,
} from './harness.js';
import { classifyCmi5Statement } from '../check.js';

const READ = 'http://example.org/verbs/read';

describe('cmi5 statement types (7.1.3, 9.6.2.1)', () => {
  it('classifies by the cmi5 category and the contextTemplate', () => {
    const session = initialized();
    const defined = auStatement(session, 'completed', { result: RESULTS.completed });
    const allowed = auStatement(session, READ, { cmi5Category: false });
    const outside = { ...allowed, context: { registration: allowed.context?.registration } };
    expect(classifyCmi5Statement(defined, session.registration)).toBe('defined');
    expect(classifyCmi5Statement(allowed, session.registration)).toBe('allowed');
    expect(classifyCmi5Statement(outside, session.registration)).toBe('not-allowed');
  });

  it('accepts a cmi5 allowed statement between initialized and terminated (7.1.3)', () => {
    const session = initialized();
    const result = check(session.registration, [
      auStatement(session, READ, { cmi5Category: false }),
    ]);
    expect(result).toMatchObject({ ok: true, kinds: ['allowed'] });
  });

  it('refuses a not-allowed statement by default, and accepts it when asked (6.3)', () => {
    const session = initialized();
    const statement = auStatement(session, READ, {
      cmi5Category: false,
    });
    const outside = { ...statement, context: {} };
    expect(codes(check(session.registration, [outside]))).toEqual(['not-cmi5']);
    const accepted = check(session.registration, [outside], { acceptNotAllowed: true });
    expect(accepted).toMatchObject({ ok: true, kinds: ['not-allowed'] });
    expect(accepted.ok && accepted.registration).toBe(session.registration);
  });

  it('holds an accepted not-allowed statement to the launch actor (9.2)', () => {
    const session = initialized();
    const plain = { ...auStatement(session, READ, { cmi5Category: false }) };
    delete plain.context;
    const forged = { ...plain, actor: { mbox: 'mailto:someone@example.org' } };
    expect(check(session.registration, [forged], { acceptNotAllowed: true })).toMatchObject({
      ok: false,
      status: 403,
      problems: [{ code: 'other-actor' }],
    });
    expect(check(session.registration, [plain], { acceptNotAllowed: true }).ok).toBe(true);
  });

  it('does not call a statement allowed when it lacks the session id (10.2.1, 9.6.3.1)', () => {
    const session = initialized();
    const statement = auStatement(session, READ, { cmi5Category: false });
    const context = { ...statement.context };
    delete context.extensions;
    const without = { ...statement, context };
    expect(classifyCmi5Statement(without, session.registration)).toBe('not-allowed');
    expect(codes(check(session.registration, [without]))).toEqual(['not-cmi5']);
  });

  it('refuses a cmi5 category statement with a verb cmi5 does not define (9.3)', () => {
    const session = initialized();
    expect(codes(check(session.registration, [auStatement(session, READ)]))).toEqual([
      'not-a-cmi5-verb',
    ]);
  });

  it('refuses the verbs only the LMS may use with 403 (9.3.1, 9.3.6, 9.3.7, 9.3.9)', () => {
    const session = initialized();
    for (const verb of ['launched', 'abandoned', 'waived', 'satisfied']) {
      const result = check(session.registration, [auStatement(session, verb)]);
      expect(result, verb).toMatchObject({ ok: false, status: 403 });
      expect(codes(result), verb).toEqual(['lms-only-verb']);
    }
  });

  it('refuses voiding with 403, whatever the context (6.3)', () => {
    const session = initialized();
    const voiding = {
      ...auStatement(session, 'http://adlnet.gov/expapi/verbs/voided'),
      object: { objectType: 'StatementRef' as const, id: '20000000-0000-4000-8000-000000000001' },
    };
    const result = check(session.registration, [voiding], { acceptNotAllowed: true });
    expect(result).toMatchObject({ ok: false, status: 403 });
    expect(codes(result)).toEqual(['voiding-not-allowed']);
  });
});

describe('cmi5 statement properties (9.1, 9.2, 9.4, 9.6, 9.7)', () => {
  it('refuses a statement without an id (9.1)', () => {
    const session = initialized();
    const { id: _id, ...statement } = auStatement(session, 'completed', {
      result: RESULTS.completed,
    });
    expect(codes(check(session.registration, [statement]))).toEqual(['missing-id']);
  });

  it('refuses a statement without a timestamp, or not in UTC (9.7)', () => {
    const session = initialized();
    const { timestamp: _t, ...untimed } = auStatement(session, 'completed', {
      result: RESULTS.completed,
    });
    expect(codes(check(session.registration, [untimed]))).toEqual(['missing-timestamp']);
    const zoned = {
      ...auStatement(session, 'completed', { result: RESULTS.completed }),
      timestamp: '2026-12-22T10:00:01+01:00',
    };
    expect(codes(check(session.registration, [zoned]))).toEqual(['not-utc']);
    const zero = { ...zoned, timestamp: '2026-12-22T09:00:01+00:00' };
    expect(check(session.registration, [zero]).ok).toBe(true);
  });

  it('refuses another actor with 403 (9.2)', () => {
    const session = initialized();
    const statement = {
      ...auStatement(session, 'completed', { result: RESULTS.completed }),
      actor: { ...ACTOR, account: { ...ACTOR.account, name: 'learner-9' } },
    };
    expect(check(session.registration, [statement])).toMatchObject({ ok: false, status: 403 });
  });

  it('refuses an object that is not the launched AU (9.4)', () => {
    const session = initialized();
    const statement = {
      ...auStatement(session, 'completed', { result: RESULTS.completed }),
      object: { objectType: 'Activity' as const, id: IDS.quiz },
    };
    expect(codes(check(session.registration, [statement]))).toEqual(['other-object']);
  });

  it('refuses a defined statement of another session, or without the template (9.6.1, 9.6.2.3, 9.6.3.1, 10.2.1)', () => {
    const session = initialized();
    const other = auStatement({ ...session, sessionId: 'session-old' }, 'completed', {
      result: RESULTS.completed,
    });
    expect(codes(check(session.registration, [other]))).toEqual(['no-session']);
    const base = auStatement(session, 'completed', { result: RESULTS.completed });
    const ungrouped = {
      ...base,
      context: {
        ...base.context,
        contextActivities: { ...base.context?.contextActivities, grouping: [] },
      },
    };
    expect(codes(check(session.registration, [ungrouped]))).toEqual(['missing-template']);
    const unregistered = {
      ...base,
      context: { ...base.context, registration: '00000000-0000-4000-8000-00000000ffff' },
    };
    expect(codes(check(session.registration, [unregistered]))).toEqual(['missing-template']);
    const upper = {
      ...base,
      context: { ...base.context, registration: base.context?.registration?.toUpperCase() },
    };
    expect(check(session.registration, [upper]).ok).toBe(true);
  });

  it('refuses statements when no session was launched (9.6.3.1)', () => {
    const registration = started().registration;
    const statement = auStatement(
      {
        sessionId: 'session-1',
        publisherId: IDS.quiz,
        activityId: registration.aus[2]?.activityId ?? '',
      },
      'initialized',
    );
    expect(codes(check(registration, [statement]))).toEqual(['no-session']);
  });
});

describe('cmi5 results (9.5)', () => {
  it('allows a score only on passed and failed (9.5.1)', () => {
    const session = initialized();
    const scored = auStatement(session, 'completed', {
      result: { ...RESULTS.completed, score: { scaled: 0.9 } },
    });
    expect(codes(check(session.registration, [scored]))).toEqual(['score-not-allowed']);
  });

  it('requires a scaled score from 0 to 1, and integer raw, min and max with raw needing both (9.5.1)', () => {
    const session = initialized(IDS.reading);
    const passed = (score: object): string[] =>
      codes(
        check(session.registration, [
          auStatement(session, 'passed', { result: { ...RESULTS.passed, score } }),
        ]),
      );
    expect(passed({ scaled: -0.5 })).toEqual(['invalid-score']);
    expect(passed({ raw: 7 })).toEqual(['invalid-score']);
    expect(passed({ raw: 7, min: 0 })).toEqual(['invalid-score']);
    expect(passed({ raw: 7.5, min: 0, max: 10 })).toEqual(['invalid-score']);
    expect(passed({ raw: 7, min: 0.5, max: 10 })).toEqual(['invalid-score']);
    expect(passed({ raw: 7, min: 0, max: 10 })).toEqual([]);
    expect(passed({ scaled: 1 })).toEqual([]);
  });

  it('requires success true on passed and false on failed, and nowhere else (9.5.2)', () => {
    const session = initialized(IDS.reading);
    const run = (verb: string, result: object): string[] =>
      codes(check(session.registration, [auStatement(session, verb, { result })]));
    expect(run('passed', { duration: 'PT1M' })).toContain('success-mismatch');
    expect(run('passed', { success: false, duration: 'PT1M' })).toContain('success-mismatch');
    expect(run('failed', { success: true, duration: 'PT1M' })).toContain('success-mismatch');
    expect(run('completed', { completion: true, success: true, duration: 'PT1M' })).toContain(
      'success-mismatch',
    );
    expect(run('terminated', { success: true, duration: 'PT1M' })).toContain('success-mismatch');
  });

  it('requires completion true on completed and nowhere else (9.5.3)', () => {
    const session = initialized(IDS.reading);
    const run = (verb: string, result: object): string[] =>
      codes(check(session.registration, [auStatement(session, verb, { result })]));
    expect(run('completed', { duration: 'PT1M' })).toContain('completion-mismatch');
    expect(run('completed', { completion: false, duration: 'PT1M' })).toContain(
      'completion-mismatch',
    );
    expect(run('passed', { success: true, completion: true, duration: 'PT1M' })).toContain(
      'completion-mismatch',
    );
  });

  it('requires a duration on completed, passed, failed and terminated (9.5.4.1)', () => {
    const session = initialized(IDS.reading);
    for (const [verb, result] of [
      ['completed', { completion: true }],
      ['passed', { success: true }],
      ['failed', { success: false }],
      ['terminated', undefined],
    ] as const) {
      const statement = auStatement(session, verb, result === undefined ? {} : { result });
      expect(codes(check(session.registration, [statement])), verb).toEqual(['missing-duration']);
    }
  });

  it('requires the moveOn category exactly when success or completion is present (9.6.2.2)', () => {
    const session = initialized(IDS.reading);
    const missing = auStatement(session, 'completed', {
      result: RESULTS.completed,
      moveOnCategory: false,
    });
    expect(codes(check(session.registration, [missing]))).toEqual(['move-on-category']);
    const extra = auStatement(session, 'terminated', {
      result: RESULTS.terminated,
      moveOnCategory: true,
    });
    expect(codes(check(session.registration, [extra]))).toEqual(['move-on-category']);
    const allowed = auStatement(session, READ, {
      cmi5Category: false,
      moveOnCategory: true,
    });
    expect(codes(check(session.registration, [allowed]))).toEqual(['move-on-category']);
  });

  it('does not check the progress extension value (xAPI Data 4.1: never reject on extension values)', () => {
    const session = initialized(IDS.reading);
    const statement = auStatement(session, 'http://example.org/verbs/progressed', {
      cmi5Category: false,
      result: { extensions: { [CMI5_EXTENSIONS.progress]: 'half' } },
    });
    expect(check(session.registration, [statement]).ok).toBe(true);
  });
});

describe('masteryScore (9.3.4, 9.3.5, 9.6.3.2)', () => {
  const scored =
    (verb: 'passed' | 'failed', scaled: number, masteryScore?: number) =>
    (session: ReturnType<typeof initialized>): string[] =>
      codes(
        check(session.registration, [
          auStatement(session, verb, {
            result: { ...RESULTS[verb], score: { scaled } },
            ...(masteryScore === undefined ? {} : { masteryScore }),
          }),
        ]),
      );

  it('requires the masteryscore extension of the launch data on a scored passed or failed (9.6.3.2)', () => {
    const session = initialized(IDS.quiz);
    expect(scored('passed', 0.9)(session)).toEqual(['mastery-score']);
    expect(scored('passed', 0.9, 0.6)(session)).toEqual(['mastery-score']);
    expect(scored('passed', 0.9, 0.5)(session)).toEqual([]);
    const unscored = auStatement(session, 'passed', { result: RESULTS.passed });
    expect(check(session.registration, [unscored]).ok).toBe(true);
  });

  it('refuses a passed score below the masteryScore (9.3.4)', () => {
    const session = initialized(IDS.quiz);
    expect(scored('passed', 0.49, 0.5)(session)).toEqual(['mastery-score']);
    expect(scored('passed', 0.5, 0.5)(session)).toEqual([]);
  });

  it('refuses a failed score at or above the masteryScore (9.3.5)', () => {
    const session = initialized(IDS.quiz);
    expect(scored('failed', 0.5, 0.5)(session)).toEqual(['mastery-score']);
    expect(scored('failed', 0.49, 0.5)(session)).toEqual([]);
  });

  it('uses the masteryScore of the launch data, not the course structure (10.2.4)', () => {
    const launched = launch(started().registration, IDS.quiz, { masteryScore: 0.7 });
    const session = {
      ...launched,
      registration: accept(launched.registration, [auStatement(launched, 'initialized')]),
    };
    expect(scored('passed', 0.6, 0.5)(session)).toEqual(['mastery-score']);
    expect(scored('passed', 0.7, 0.7)(session)).toEqual([]);
  });

  it('checks nothing when the launch data has no masteryScore', () => {
    const session = initialized(IDS.reading);
    expect(scored('passed', 0.1)(session)).toEqual([]);
  });
});

describe('launchMode (10.2.2)', () => {
  it('allows only initialized and terminated in Browse and Review', () => {
    for (const launchMode of ['Browse', 'Review'] as const) {
      const launched = launch(started().registration, IDS.reading, { launchMode });
      const registration = accept(launched.registration, [auStatement(launched, 'initialized')]);
      const completed = auStatement(launched, 'completed', { result: RESULTS.completed });
      expect(codes(check(registration, [completed])), launchMode).toEqual(['mode-forbids-verb']);
      const read = auStatement(launched, READ, { cmi5Category: false });
      expect(check(registration, [read]).ok, launchMode).toBe(true);
      const terminated = auStatement(launched, 'terminated', {
        result: RESULTS.terminated,
        at: T0 + 2 * SECOND,
      });
      expect(check(registration, [terminated]).ok, launchMode).toBe(true);
    }
  });
});
