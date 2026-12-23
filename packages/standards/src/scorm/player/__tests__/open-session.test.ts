import { describe, expect, it } from 'vitest';
import { type PlayerEvent } from '../answers.js';
import { type PlayerSession } from '../content-api.js';
import { openSession, type SessionAnswer } from '../open-session.js';

const SESSION: PlayerSession = {
  settings: { scormVersion: '1.2' },
  learner: { id: 'l', name: 'Ada' },
  stored: null,
  page: 1,
  finished: false,
  launchHref: 'index.html',
};

async function opened(...answers: (SessionAnswer | 'unreachable')[]) {
  const events: PlayerEvent[] = [];
  const session = await openSession({
    ask: () => {
      const answer = answers.shift();
      return answer === undefined || answer === 'unreachable'
        ? Promise.reject(new TypeError('failed to fetch'))
        : Promise.resolve(answer);
    },
    notify: (event) => void events.push(event),
    wait: () => Promise.resolve(),
  });
  return { session, events };
}

describe('opening the session of a launch', () => {
  it('asks again while the server does not answer, and says so once', async () => {
    const down = { status: 503 };
    const { session, events } = await opened('unreachable', down, down, down, {
      status: 200,
      session: SESSION,
    });
    expect(session).toEqual(SESSION);
    expect(events).toEqual([{ event: 'stopped', reason: 'offline' }]);
  });

  it.each([
    [{ status: 409, code: 'launch_superseded' }, 'superseded'],
    [{ status: 404, code: 'not_found' }, 'not_allowed'],
    [{ status: 400, code: 'validation_failed' }, 'refused'],
    [{ status: 200, session: { ...SESSION, finished: true } }, 'ended'],
  ] as const)('does not play after %o', async (answer, reason) => {
    const { session, events } = await opened(answer);
    expect(session).toBeUndefined();
    expect(events).toEqual([{ event: 'stopped', reason }]);
  });
});
