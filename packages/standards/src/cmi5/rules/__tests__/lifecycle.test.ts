import { describe, expect, it } from 'vitest';
import { type Result, type Statement } from '../../../xapi/statement/types.js';
import { validateXapiStatement } from '../../../xapi/statement/validate.js';
import { cmi5ActivityId } from '../../launch/activity-ids.js';
import { buildCmi5LaunchData } from '../../launch/launch-data.js';
import {
  CMI5_ACTIVITY_TYPES,
  CMI5_CATEGORY,
  CMI5_EXTENSIONS,
  CMI5_VERBS,
  MOVE_ON_CATEGORY,
  type MoveOn,
} from '../../vocabulary.js';
import {
  ACTOR,
  BASE,
  IDS,
  REGISTRATION,
  RESULTS,
  SECOND,
  T0,
  accept,
  auStatement,
  check,
  counter,
  course,
  initialized,
  iso,
  launch,
  started,
} from './harness.js';
import { launchCmi5Au, startCmi5Registration } from '../registration.js';
import { cmi5AuSatisfied, evaluateCmi5Satisfaction } from '../satisfaction.js';
import { abandonCmi5Session, cmi5SessionIdle, cmi5SessionOpen } from '../session.js';
import { summariseCmi5Au } from '../summary.js';
import { type Cmi5AuRecord } from '../types.js';
import { waiveCmi5Au } from '../waive.js';

function expectValidXapi(statements: Statement[]): void {
  for (const statement of statements) {
    expect(validateXapiStatement(statement), JSON.stringify(statement)).toMatchObject({ ok: true });
  }
}

function verbs(statements: Statement[]): string[] {
  return statements.map((statement) => statement.verb.id);
}

function blockId(publisherId: string): string {
  return cmi5ActivityId({ base: BASE, publisherId, kind: 'block' });
}

describe('startCmi5Registration (9.6.1)', () => {
  it('keeps one record per AU with its LMS activity id and the course structure moveOn', () => {
    const { registration, statements } = started();
    expect(registration.aus.map((au) => au.publisherId)).toEqual([
      IDS.igneous,
      IDS.sedimentary,
      IDS.quiz,
      IDS.reading,
    ]);
    expect(registration.aus[0]).toMatchObject({
      activityId: `${BASE}/au/${encodeURIComponent(IDS.igneous)}`,
      moveOn: 'CompletedOrPassed',
      masteryScore: 0.8,
    });
    expect(registration).toMatchObject({
      registration: REGISTRATION,
      session: null,
      satisfied: [],
      revision: 0,
    });
    expect(statements).toEqual([]);
  });

  it('issues satisfied statements at registration for blocks of NotApplicable AUs, innermost first (9.6.1, 9.3.9)', () => {
    const base = course();
    const lenient = {
      ...base,
      aus: base.aus.map((au) => ({ ...au, moveOn: 'NotApplicable' as MoveOn })),
    };
    const { registration, statements } = startCmi5Registration(
      { registration: REGISTRATION, actor: ACTOR, activityIdBase: BASE, course: lenient },
      { now: T0, newId: counter() },
    );
    expect(statements.map((statement) => (statement.object as { id: string }).id)).toEqual([
      blockId(IDS.extra),
      blockId(IDS.kinds),
      blockId(IDS.cycle),
      cmi5ActivityId({ base: BASE, publisherId: IDS.course, kind: 'course' }),
    ]);
    const sessions = new Set(
      statements.map((statement) => statement.context?.extensions?.[CMI5_EXTENSIONS.sessionId]),
    );
    expect(sessions.size).toBe(1);
    expect(registration.satisfied).toHaveLength(4);
    expectValidXapi(statements);
  });

  it('refuses a registration that is not a UUID and an actor cmi5 does not allow', () => {
    const input = {
      registration: REGISTRATION,
      actor: ACTOR,
      activityIdBase: BASE,
      course: course(),
    };
    expect(() => startCmi5Registration({ ...input, registration: 'r-1' }, { now: T0 })).toThrow(
      /UUID/,
    );
    expect(() =>
      startCmi5Registration(
        { ...input, actor: { ...ACTOR, name: 'Ada' } as typeof ACTOR },
        { now: T0 },
      ),
    ).toThrow(/actor/);
  });
});

describe('launchCmi5Au (9.3.1, 9.3.6)', () => {
  it('returns the launched statement with the launch extensions and starts the session (9.3.1, 9.6.3.3-9.6.3.7)', () => {
    const launched = launch(started().registration, IDS.quiz, { masteryScore: 0.6 });
    expect(launched.statements).toHaveLength(1);
    const [statement] = launched.statements;
    expect(statement).toMatchObject({
      verb: { id: CMI5_VERBS.launched },
      object: { id: launched.activityId },
      timestamp: iso(T0),
      context: {
        registration: REGISTRATION,
        contextActivities: { category: [{ id: CMI5_CATEGORY }], grouping: [{ id: IDS.quiz }] },
        extensions: {
          [CMI5_EXTENSIONS.sessionId]: launched.sessionId,
          [CMI5_EXTENSIONS.launchMode]: 'Normal',
          [CMI5_EXTENSIONS.launchUrl]: 'https://content.example.org/rocks/start.html',
          [CMI5_EXTENSIONS.moveOn]: 'CompletedAndPassed',
          [CMI5_EXTENSIONS.masteryScore]: 0.6,
        },
      },
    });
    expectValidXapi(launched.statements);
    expect(launched.registration.session).toMatchObject({
      phase: 'launched',
      sessionId: launched.sessionId,
    });
    expect(launched.registration.aus[2]).toMatchObject({ masteryScore: 0.6, normalSessions: 1 });
    expect(launched.registration.revision).toBe(1);
  });

  it('abandons the active session of the registration first, with its duration (9.3.6, 9.5.4.2)', () => {
    const session = initialized(IDS.reading);
    const read = auStatement(session, 'http://example.org/verbs/read', {
      cmi5Category: false,
      at: T0 + 2 * SECOND,
    });
    const registration = accept(session.registration, [read], { now: T0 + 90 * SECOND });
    const next = launch(registration, IDS.quiz, { now: T0 + 300 * SECOND });
    expect(verbs(next.statements)).toEqual([CMI5_VERBS.abandoned, CMI5_VERBS.launched]);
    const [abandoned] = next.statements;
    expect(abandoned).toMatchObject({
      object: { id: session.activityId },
      result: { duration: 'PT90S' },
      context: { extensions: { [CMI5_EXTENSIONS.sessionId]: session.sessionId } },
    });
    expectValidXapi(next.statements);
    expect(next.registration.aus[3]?.totalSeconds).toBe(90);
  });

  it('does not abandon a terminated session', () => {
    const session = initialized(IDS.reading);
    const registration = accept(session.registration, [
      auStatement(session, 'terminated', { result: RESULTS.terminated, at: T0 + 2 * SECOND }),
    ]);
    expect(verbs(launch(registration, IDS.quiz, { now: T0 + 300 * SECOND }).statements)).toEqual([
      CMI5_VERBS.launched,
    ]);
  });

  it('leaves the launchParameters and masteryScore extensions out when the launch has none', () => {
    const launched = launch(started().registration, IDS.reading, { masteryScore: null });
    const extensions = launched.statements.at(-1)?.context?.extensions ?? {};
    expect(Object.keys(extensions)).not.toContain(CMI5_EXTENSIONS.launchParameters);
    expect(Object.keys(extensions)).not.toContain(CMI5_EXTENSIONS.masteryScore);
  });

  it('refuses a session id already in use, and a contextTemplate for another AU (9.6.3.1, 9.6.2.3)', () => {
    const { registration, sessionId } = launch(started().registration, IDS.reading);
    expect(() => launch(registration, IDS.quiz, { sessionId })).toThrow(/new session id/);
    const [record] = registration.aus;
    if (record === undefined) {
      throw new Error('expected an AU');
    }
    const input = {
      activityId: record.activityId,
      actor: ACTOR,
      registration: REGISTRATION,
      sessionId: 'session-9',
      publisherId: IDS.quiz,
      launchMode: 'Normal' as const,
      moveOn: record.moveOn,
    };
    const launchUrl = 'https://content.example.org/rocks/start.html';
    const right = { ...input, publisherId: record.publisherId, launchParameters: '{"level":2}' };
    const launchData = buildCmi5LaunchData(right);
    const { statements } = launchCmi5Au(registration, { launchData, launchUrl }, { now: T0 });
    expect(statements.at(-1)?.context?.extensions).toMatchObject({
      [CMI5_EXTENSIONS.launchParameters]: '{"level":2}',
    });
    expect(() =>
      launchCmi5Au(
        registration,
        { launchData: buildCmi5LaunchData(input), launchUrl },
        { now: T0 },
      ),
    ).toThrow(/publisher id/);
    const elsewhere = { ...input, activityId: 'https://lms.example.org/cmi5/other/au/x' };
    expect(() =>
      launchCmi5Au(
        registration,
        { launchData: buildCmi5LaunchData(elsewhere), launchUrl },
        { now: T0 },
      ),
    ).toThrow(/No AU of this registration/);
  });

  it('refuses launch data for another registration', () => {
    const launched = launch(started().registration, IDS.quiz);
    const other = {
      ...launched.registration,
      registration: '00000000-0000-4000-8000-00000000ffff',
    };
    expect(() => launch(other, IDS.quiz)).toThrow(/another registration/);
  });
});

describe('sessions over time (8.2.1, 9.3.6, 9.3.8)', () => {
  it('abandons an idle session for a sweeper, and does nothing without an active one', () => {
    const session = initialized(IDS.reading);
    const registration = session.registration;
    expect(
      cmi5SessionIdle(registration, { now: T0 + 5 * SECOND + 600 * SECOND, idleSeconds: 600 }),
    ).toBe(false);
    expect(
      cmi5SessionIdle(registration, { now: T0 + 5 * SECOND + 601 * SECOND, idleSeconds: 600 }),
    ).toBe(true);
    const swept = abandonCmi5Session(registration, { now: T0 + 700 * SECOND, newId: counter() });
    expect(verbs(swept.statements)).toEqual([CMI5_VERBS.abandoned]);
    expect(swept.registration.session?.phase).toBe('abandoned');
    expect(abandonCmi5Session(swept.registration, { now: T0 + 800 * SECOND }).statements).toEqual(
      [],
    );
    expect(cmi5SessionIdle(swept.registration, { now: T0 + 9_000 * SECOND, idleSeconds: 1 })).toBe(
      false,
    );
  });

  it('keeps a session open until terminated plus grace, and never after abandoned', () => {
    const session = initialized(IDS.reading);
    const open = (
      registration: typeof session.registration,
      now: number,
      sessionId = session.sessionId,
    ): boolean => cmi5SessionOpen(registration, { sessionId, now, graceSeconds: 60 });
    expect(open(session.registration, T0 + 9_000 * SECOND)).toBe(true);
    expect(open(session.registration, T0, 'session-other')).toBe(false);
    const terminated = accept(
      session.registration,
      [auStatement(session, 'terminated', { result: RESULTS.terminated, at: T0 + 2 * SECOND })],
      { now: T0 + 10 * SECOND },
    );
    expect(open(terminated, T0 + 70 * SECOND)).toBe(true);
    expect(open(terminated, T0 + 70 * SECOND + 1)).toBe(false);
    const abandoned = abandonCmi5Session(session.registration, {
      now: T0 + 20 * SECOND,
    }).registration;
    expect(open(abandoned, T0 + 20 * SECOND)).toBe(false);
  });
});

describe('satisfaction (9.3.9, 13.1.4 moveOn)', () => {
  function record(moveOn: MoveOn, overrides: Partial<Cmi5AuRecord> = {}): Cmi5AuRecord {
    return {
      publisherId: 'p',
      activityId: 'https://lms.example.org/a',
      moveOn,
      masteryScore: null,
      completedAt: null,
      passed: null,
      failed: null,
      waived: null,
      progress: null,
      normalSessions: 0,
      totalSeconds: 0,
      ...overrides,
    };
  }
  const passed = { passed: { at: iso(T0), score: null } };
  const completed = { completedAt: iso(T0) };

  it('meets each moveOn value as 13.1.4 defines it, and counts a waived AU as met', () => {
    expect(cmi5AuSatisfied(record('NotApplicable'))).toBe(true);
    expect(cmi5AuSatisfied(record('Completed', completed))).toBe(true);
    expect(cmi5AuSatisfied(record('Completed', passed))).toBe(false);
    expect(cmi5AuSatisfied(record('Passed', passed))).toBe(true);
    expect(cmi5AuSatisfied(record('Passed', { failed: { at: iso(T0), score: null } }))).toBe(false);
    expect(cmi5AuSatisfied(record('CompletedAndPassed', completed))).toBe(false);
    expect(cmi5AuSatisfied(record('CompletedAndPassed', { ...completed, ...passed }))).toBe(true);
    expect(cmi5AuSatisfied(record('CompletedOrPassed', passed))).toBe(true);
    expect(cmi5AuSatisfied(record('CompletedOrPassed', completed))).toBe(true);
    expect(cmi5AuSatisfied(record('CompletedOrPassed'))).toBe(false);
    expect(
      cmi5AuSatisfied(record('Passed', { waived: { at: iso(T0), reason: 'Tested Out' } })),
    ).toBe(true);
  });

  it('issues a satisfied statement per block as its AUs are met, under the launch session id, once each', () => {
    const session = initialized(IDS.reading);
    const result = check(session.registration, [
      auStatement(session, 'passed', { result: RESULTS.passed }),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.statements).toHaveLength(1);
    expect(result.statements[0]).toMatchObject({
      verb: { id: CMI5_VERBS.satisfied },
      object: { id: blockId(IDS.extra), definition: { type: CMI5_ACTIVITY_TYPES.block } },
      context: {
        contextActivities: { grouping: [{ id: IDS.extra }] },
        extensions: { [CMI5_EXTENSIONS.sessionId]: session.sessionId },
      },
    });
    expectValidXapi(result.statements);
    const again = check(result.registration, [
      auStatement(session, 'terminated', { result: RESULTS.terminated, at: T0 + 2 * SECOND }),
    ]);
    expect(again.ok && again.statements).toEqual([]);
  });

  it('satisfies a block only when the AUs of its nested blocks are met too, and the course last', () => {
    const quiz = initialized(IDS.quiz);
    const afterQuiz = accept(quiz.registration, [
      auStatement(quiz, 'completed', { result: RESULTS.completed }),
      auStatement(quiz, 'passed', { result: RESULTS.passed }),
    ]);
    expect(evaluateCmi5Satisfaction(course(), afterQuiz).blocks).toEqual([]);
    const reading = initialized(IDS.reading, afterQuiz);
    const result = check(reading.registration, [
      auStatement(reading, 'passed', { result: RESULTS.passed }),
    ]);
    expect(
      result.ok && result.statements.map((statement) => (statement.object as { id: string }).id),
    ).toEqual([blockId(IDS.extra), blockId(IDS.cycle)]);
    if (!result.ok) {
      return;
    }
    const igneous = initialized(IDS.igneous, result.registration);
    const last = check(igneous.registration, [
      auStatement(igneous, 'completed', { result: RESULTS.completed }),
    ]);
    expect(
      last.ok && last.statements.map((statement) => (statement.object as { id: string }).id),
    ).toEqual([
      blockId(IDS.kinds),
      cmi5ActivityId({ base: BASE, publisherId: IDS.course, kind: 'course' }),
    ]);
    expect(last.ok && last.statements[1]?.object).toMatchObject({
      definition: { type: CMI5_ACTIVITY_TYPES.course },
    });
  });
});

describe('waiveCmi5Au (9.3.7)', () => {
  it('writes a waived statement with success, completion, reason and the moveOn category, under a new session id', () => {
    const { registration } = started();
    const result = waiveCmi5Au(
      registration,
      course(),
      { publisherId: IDS.reading, reason: 'Tested Out' },
      {
        now: T0,
        newId: counter(),
      },
    );
    const [waived, satisfied] = result.statements;
    expect(waived).toMatchObject({
      verb: { id: CMI5_VERBS.waived },
      result: {
        success: true,
        completion: true,
        extensions: { [CMI5_EXTENSIONS.reason]: 'Tested Out' },
      },
      context: {
        contextActivities: { category: [{ id: CMI5_CATEGORY }, { id: MOVE_ON_CATEGORY }] },
      },
    });
    const sessionId = waived?.context?.extensions?.[CMI5_EXTENSIONS.sessionId];
    expect(satisfied?.context?.extensions?.[CMI5_EXTENSIONS.sessionId]).toBe(sessionId);
    expectValidXapi(result.statements);
    expect(result.registration.revision).toBe(1);
    expect(summariseCmi5Au(result.registration, IDS.reading)).toMatchObject({
      completed: true,
      success: 'passed',
      waived: true,
      satisfied: true,
      countsForCredit: true,
    });
  });

  it('refuses an AU the course does not have', () => {
    const { registration } = started();
    const waive = { publisherId: 'https://courses.example.org/none', reason: 'Tested Out' };
    expect(() => waiveCmi5Au(registration, course(), waive, { now: T0 })).toThrow(/has no AU/);
  });

  it('refuses a second waive of the AU in the registration, and an empty reason (9.3.7, 9.5.5.2)', () => {
    const { registration } = started();
    const waived = waiveCmi5Au(
      registration,
      course(),
      { publisherId: IDS.reading, reason: 'Administrative' },
      { now: T0 },
    );
    expect(() =>
      waiveCmi5Au(
        waived.registration,
        course(),
        { publisherId: IDS.reading, reason: 'Administrative' },
        { now: T0 },
      ),
    ).toThrow(/already waived/);
    expect(() =>
      waiveCmi5Au(registration, course(), { publisherId: IDS.quiz, reason: ' ' }, { now: T0 }),
    ).toThrow(/reason/);
  });
});

describe('summariseCmi5Au (the SCORM outcome shape)', () => {
  it('reports an AU never launched as unknown and not for credit', () => {
    expect(summariseCmi5Au(started().registration, IDS.quiz)).toEqual({
      completed: false,
      success: 'unknown',
      scoreRaw: null,
      scoreScaled: null,
      totalTimeSeconds: 0,
      resumable: false,
      countsForCredit: false,
      satisfied: false,
      waived: false,
      moveOn: 'CompletedAndPassed',
      progress: null,
    });
  });

  it('takes the score of passed over failed, sums session time and reads progress', () => {
    const quiz = initialized(IDS.quiz);
    const failed = accept(quiz.registration, [
      auStatement(quiz, 'http://example.org/verbs/progressed', {
        cmi5Category: false,
        result: { extensions: { [CMI5_EXTENSIONS.progress]: 40 } },
      }),
      auStatement(quiz, 'failed', {
        result: { ...RESULTS.failed, score: { raw: 3, min: 0, max: 10, scaled: 0.3 } },
        masteryScore: 0.5,
      }),
      auStatement(quiz, 'terminated', { result: { duration: 'PT2M' }, at: T0 + 2 * SECOND }),
    ]);
    expect(summariseCmi5Au(failed, IDS.quiz)).toMatchObject({
      success: 'failed',
      scoreRaw: 3,
      scoreScaled: 0.3,
      totalTimeSeconds: 120,
      progress: 0.4,
      countsForCredit: true,
    });
    const retry = initialized(IDS.quiz, failed);
    const passed = accept(retry.registration, [
      auStatement(retry, 'passed', {
        result: { ...RESULTS.passed, score: { raw: 8, min: 0, max: 10 } },
      }),
      auStatement(retry, 'completed', { result: RESULTS.completed }),
    ]);
    expect(summariseCmi5Au(passed, IDS.quiz)).toMatchObject({
      completed: true,
      success: 'passed',
      scoreRaw: 8,
      scoreScaled: 0.8,
      progress: 1,
      satisfied: true,
    });
  });

  it('prefers the scaled score to one worked out from raw, and refuses an unknown AU', () => {
    const { registration } = started();
    const at = iso(T0);
    const score = { scaled: 0.8, raw: 5, min: 0, max: 100 };
    const scored = {
      ...registration,
      aus: registration.aus.map((au) => ({ ...au, passed: { at, score } })),
    };
    expect(summariseCmi5Au(scored, IDS.quiz).scoreScaled).toBe(0.8);
    expect(() => summariseCmi5Au(registration, 'https://courses.example.org/none')).toThrow(
      /has no AU/,
    );
  });

  it('keeps the failed score with the latest timestamp, whatever order they arrive in', () => {
    const fail = (raw: number): Result => ({
      ...RESULTS.failed,
      score: { raw, min: 0, max: 100 },
    });
    const first = initialized(IDS.reading);
    const afterFirst = accept(first.registration, [
      auStatement(first, 'failed', { result: fail(40), at: T0 + 9 * SECOND }),
    ]);
    const second = launch(afterFirst, IDS.reading);
    const afterSecond = accept(second.registration, [
      auStatement(second, 'initialized', { at: T0 + SECOND }),
      auStatement(second, 'failed', { result: fail(20), at: T0 + 2 * SECOND }),
    ]);
    expect(summariseCmi5Au(afterSecond, IDS.reading).scoreRaw).toBe(40);
    const third = launch(afterSecond, IDS.reading);
    const afterThird = accept(third.registration, [
      auStatement(third, 'initialized', { at: T0 + SECOND }),
      auStatement(third, 'failed', { result: fail(60), at: T0 + 10 * SECOND }),
    ]);
    expect(summariseCmi5Au(afterThird, IDS.reading).scoreRaw).toBe(60);
  });

  it('does not count Browse or Review sessions for credit (10.2.2)', () => {
    const browsed = launch(started().registration, IDS.quiz, { launchMode: 'Browse' });
    expect(summariseCmi5Au(browsed.registration, IDS.quiz).countsForCredit).toBe(false);
  });
});
