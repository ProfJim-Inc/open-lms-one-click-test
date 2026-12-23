import { canRetry, OFFLINE_AFTER, type PlayerEvent, reasonFor, waitAfter } from './answers.js';
import { type PlayerSession } from './content-api.js';

export interface SessionAnswer {
  status: number;
  code?: string;
  session?: PlayerSession;
}

export interface OpenOptions {
  /** Asks for the session. Rejects when the server cannot be reached. */
  ask: () => Promise<SessionAnswer>;
  notify: (event: PlayerEvent) => void;
  wait: (milliseconds: number) => Promise<void>;
}

const isPlayable = ({ status, session }: SessionAnswer): boolean =>
  status === 200 && session !== undefined && !session.finished;

/** The session to play, asked for until the server answers, or undefined when it says no. */
export async function openSession(options: OpenOptions): Promise<PlayerSession | undefined> {
  const { ask, notify, wait } = options;
  for (let failures = 1; ; failures++) {
    const answer = await ask().catch((): SessionAnswer => ({ status: 503 }));
    const { status, code, session } = answer;
    if (isPlayable(answer)) {
      return session;
    }
    if (!canRetry(status)) {
      notify({ event: 'stopped', reason: session?.finished ? 'ended' : reasonFor(code) });
      return undefined;
    }
    if (failures === OFFLINE_AFTER) {
      notify({ event: 'stopped', reason: 'offline' });
    }
    await wait(waitAfter(failures));
  }
}
