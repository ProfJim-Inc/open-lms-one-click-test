import { describe, expect, it } from 'vitest';
import {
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

const READ = 'http://example.org/verbs/read';

describe('session order (9.3, 7.1.1, 7.1.2)', () => {
  it('refuses any statement before initialized has been received (7.1.1, 9.3.2)', () => {
    const launched = launch(started().registration, IDS.reading);
    const completed = auStatement(launched, 'completed', { result: RESULTS.completed });
    expect(codes(check(launched.registration, [completed]))).toEqual(['not-initialized']);
    const read = auStatement(launched, READ, { cmi5Category: false });
    expect(codes(check(launched.registration, [read]))).toEqual(['not-initialized']);
  });

  it('accepts initialized and more in one batch, in array order', () => {
    const launched = launch(started().registration, IDS.reading);
    const result = check(launched.registration, [
      auStatement(launched, 'initialized', { at: T0 + SECOND }),
      auStatement(launched, READ, { cmi5Category: false, at: T0 + 2 * SECOND }),
    ]);
    expect(result).toMatchObject({ ok: true, kinds: ['defined', 'allowed'] });
  });

  it('refuses a statement timestamped before initialized; a tie counts as after (9.3)', () => {
    const session = initialized(IDS.reading);
    const early = auStatement(session, READ, { cmi5Category: false, at: T0 });
    expect(codes(check(session.registration, [early]))).toEqual(['before-initialized']);
    const tie = auStatement(session, READ, { cmi5Category: false, at: T0 + SECOND });
    expect(check(session.registration, [tie]).ok).toBe(true);
  });

  it('refuses a cmi5 defined verb used twice in a session (9.3)', () => {
    const session = initialized(IDS.reading);
    expect(codes(check(session.registration, [auStatement(session, 'initialized')]))).toEqual([
      'duplicate-verb',
    ]);
    const terminated = auStatement(session, 'terminated', {
      result: RESULTS.terminated,
      at: T0 + 2 * SECOND,
    });
    const registration = accept(session.registration, [terminated]);
    const again = auStatement(session, 'terminated', {
      result: RESULTS.terminated,
      at: T0 + 2 * SECOND,
    });
    expect(codes(check(registration, [again]))).toEqual(['duplicate-verb']);
  });

  it('refuses passed and failed in the same session (9.3)', () => {
    const session = initialized(IDS.reading);
    const registration = accept(session.registration, [
      auStatement(session, 'failed', { result: RESULTS.failed }),
    ]);
    expect(
      codes(check(registration, [auStatement(session, 'passed', { result: RESULTS.passed })])),
    ).toEqual(['passed-and-failed']);
  });

  it('accepts statements timestamped at or before terminated within the grace period, and none after (9.3.8)', () => {
    const session = initialized(IDS.reading);
    const terminatedAt = T0 + 10 * SECOND;
    const registration = accept(
      session.registration,
      [auStatement(session, 'terminated', { result: RESULTS.terminated, at: terminatedAt })],
      { now: T0 + 20 * SECOND },
    );
    const late = (at: number, now: number): string[] =>
      codes(
        check(registration, [auStatement(session, READ, { cmi5Category: false, at })], {
          now,
          graceSeconds: 60,
        }),
      );
    expect(late(terminatedAt, T0 + 80 * SECOND)).toEqual([]);
    expect(late(terminatedAt - SECOND, T0 + 30 * SECOND)).toEqual([]);
    expect(late(terminatedAt + 1, T0 + 30 * SECOND)).toEqual(['after-terminated']);
    expect(late(terminatedAt, T0 + 80 * SECOND + 1)).toEqual(['session-ended']);
  });

  it('refuses terminated timestamped before another statement of the session (9.3: it MUST be last)', () => {
    const session = initialized(IDS.reading);
    const registration = accept(session.registration, [
      auStatement(session, 'completed', { result: RESULTS.completed, at: T0 + 4 * SECOND }),
      auStatement(session, READ, { cmi5Category: false, at: T0 + 3 * SECOND }),
    ]);
    const terminatedAt = (at: number): string[] =>
      codes(
        check(registration, [
          auStatement(session, 'terminated', { result: RESULTS.terminated, at }),
        ]),
      );
    expect(terminatedAt(T0 + 3 * SECOND)).toEqual(['terminated-not-last']);
    expect(terminatedAt(T0 + 4 * SECOND)).toEqual([]);
  });

  it('lets other statements arrive out of timestamp order (9.3: only initialized and terminated have a place)', () => {
    const session = initialized(IDS.reading);
    const registration = accept(session.registration, [
      auStatement(session, READ, { cmi5Category: false, at: T0 + 4 * SECOND }),
    ]);
    const completed = auStatement(session, 'completed', {
      result: RESULTS.completed,
      at: T0 + 3 * SECOND,
    });
    expect(codes(check(registration, [completed]))).toEqual([]);
  });

  it('counts cmi5 allowed statements when judging that terminated is last (7.1.3, 9.3)', () => {
    const session = initialized(IDS.reading);
    const registration = accept(session.registration, [
      auStatement(session, READ, { cmi5Category: false, at: T0 + 4 * SECOND }),
    ]);
    const terminated = auStatement(session, 'terminated', {
      result: RESULTS.terminated,
      at: T0 + 3 * SECOND,
    });
    expect(codes(check(registration, [terminated]))).toEqual(['terminated-not-last']);
  });

  it('refuses every statement of an abandoned session (9.3.6)', () => {
    const session = initialized(IDS.reading);
    const relaunched = launch(session.registration, IDS.igneous, { now: T0 + 30 * SECOND });
    const statement = auStatement(session, READ, { cmi5Category: false });
    expect(codes(check(relaunched.registration, [statement]))).toEqual(['no-session']);
  });

  it('is all or nothing: one refused statement leaves the registration as it was', () => {
    const session = initialized(IDS.reading);
    const result = check(session.registration, [
      auStatement(session, 'completed', { result: RESULTS.completed }),
      auStatement(session, 'completed', { result: RESULTS.completed }),
    ]);
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(
      result.ok ? [] : result.problems.map((problem) => [problem.index, problem.code]),
    ).toEqual([
      [1, 'duplicate-verb'],
      [1, 'completed-twice'],
    ]);
  });
});

describe('registration order, per AU (9.3, 9.3.3, 9.3.4)', () => {
  function nextSession(registration: ReturnType<typeof initialized>['registration'], at: number) {
    const launched = launch(registration, IDS.reading, { now: at, sessionId: `session-at-${at}` });
    return {
      ...launched,
      registration: accept(launched.registration, [auStatement(launched, 'initialized', { at })], {
        now: at,
      }),
    };
  }

  it('refuses a second completed in the registration (9.3.3)', () => {
    const first = initialized(IDS.reading);
    const registration = accept(first.registration, [
      auStatement(first, 'completed', { result: RESULTS.completed }),
    ]);
    const second = nextSession(registration, T0 + 100 * SECOND);
    const again = auStatement(second, 'completed', {
      result: RESULTS.completed,
      at: T0 + 101 * SECOND,
    });
    expect(codes(check(second.registration, [again], { now: T0 + 101 * SECOND }))).toEqual([
      'completed-twice',
    ]);
  });

  it('refuses a second passed in the registration (9.3.4)', () => {
    const first = initialized(IDS.reading);
    const registration = accept(first.registration, [
      auStatement(first, 'passed', { result: RESULTS.passed }),
    ]);
    const second = nextSession(registration, T0 + 100 * SECOND);
    const again = auStatement(second, 'passed', { result: RESULTS.passed, at: T0 + 101 * SECOND });
    expect(codes(check(second.registration, [again], { now: T0 + 101 * SECOND }))).toEqual([
      'passed-twice',
    ]);
  });

  it('refuses failed after passed, and allows failed then passed (9.3)', () => {
    const first = initialized(IDS.reading);
    const failedFirst = accept(first.registration, [
      auStatement(first, 'failed', { result: RESULTS.failed }),
    ]);
    const second = nextSession(failedFirst, T0 + 100 * SECOND);
    const passed = auStatement(second, 'passed', { result: RESULTS.passed, at: T0 + 101 * SECOND });
    const afterPass = accept(second.registration, [passed], { now: T0 + 101 * SECOND });
    const third = nextSession(afterPass, T0 + 200 * SECOND);
    const failed = auStatement(third, 'failed', { result: RESULTS.failed, at: T0 + 201 * SECOND });
    expect(codes(check(third.registration, [failed], { now: T0 + 201 * SECOND }))).toEqual([
      'failed-after-passed',
    ]);
  });
});

describe('ended sessions (9.3.6)', () => {
  it('refuses statements of a session the sweeper abandoned', async () => {
    const { abandonCmi5Session } = await import('../session.js');
    const session = initialized(IDS.reading);
    const swept = abandonCmi5Session(session.registration, { now: T0 + 900 * SECOND }).registration;
    const read = auStatement(session, READ, { cmi5Category: false });
    expect(codes(check(swept, [read]))).toEqual(['session-ended']);
    const completed = auStatement(session, 'completed', { result: RESULTS.completed });
    expect(codes(check(swept, [completed]))).toEqual(['session-ended']);
  });

  it('refuses a statement naming a session that is not current, even when not-allowed ones are accepted', () => {
    const session = initialized(IDS.reading);
    const stale = auStatement({ ...session, sessionId: 'session-gone' }, READ, {
      cmi5Category: false,
    });
    expect(codes(check(session.registration, [stale], { acceptNotAllowed: true }))).toEqual([
      'no-session',
    ]);
  });
});
