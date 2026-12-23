import { ApiError } from '../../errors.js';
import { gaveWay } from '../../http/error-handler.js';

const tooMany = () =>
  new ApiError('too_many_requests', 'Too many requests at once. Try again shortly.');

export type AtOnce = <T>(key: string, work: () => Promise<T>) => Promise<T>;

// Elsewhere this is a 409. The player takes that as the end of the session and stops saving for
// good, while a 429 makes it send the same calls again. To xAPI content a 409 is another statement
// under the same id.
const askAgain = (err: unknown): unknown =>
  gaveWay(err)
    ? new ApiError('too_many_requests', 'The server is busy. Try again shortly.', undefined, {
        cause: err,
      })
    : err;

/**
 * Does work with one key a piece at a time, in the order it came, and refuses more when `most` are
 * under way or waiting. For work that would only wait for the piece before it, with a database
 * connection in hand.
 */
export function inTurn(most: number): AtOnce {
  const lines = new Map<string, { last: Promise<unknown>; length: number }>();
  return async (key, work) => {
    const line = lines.get(key) ?? { last: Promise.resolve(), length: 0 };
    if (line.length >= most) {
      throw tooMany();
    }
    lines.set(key, line);
    line.length += 1;
    const mine = line.last.then(work);
    line.last = mine.catch(() => undefined);
    try {
      return await mine;
    } catch (err) {
      throw askAgain(err);
    } finally {
      line.length -= 1;
      if (line.length === 0) {
        lines.delete(key);
      }
    }
  };
}

/**
 * Lets `most` pieces of work with one key run at a time and refuses the rest. Work on one launch
 * waits for its attempt with a database connection in hand, so without this one page could take
 * every connection the server has.
 */
export function atMostAtOnce(most: number): AtOnce {
  const running = new Map<string, number>();
  return async (key, work) => {
    const now = running.get(key) ?? 0;
    if (now >= most) {
      throw tooMany();
    }
    running.set(key, now + 1);
    try {
      return await work();
    } catch (err) {
      throw askAgain(err);
    } finally {
      const left = (running.get(key) ?? 1) - 1;
      if (left > 0) {
        running.set(key, left);
      } else {
        running.delete(key);
      }
    }
  };
}
