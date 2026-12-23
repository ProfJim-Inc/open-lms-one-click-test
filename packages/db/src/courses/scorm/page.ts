import { eq, sql } from 'drizzle-orm';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import {
  findScormSession,
  holdLaunched,
  type ScormAddress,
  type ScormSessionResult,
} from './session.js';

const { scormAttempts } = schema;

/**
 * Starts the page that plays a launch. Each one is a session of its own, on top of what the last
 * one saved: content that is loaded again counts its calls and its time from zero. A page that
 * was open at the same address can no longer save.
 */
export async function openScormPage(
  db: Database,
  address: ScormAddress,
): Promise<ScormSessionResult> {
  return db.transaction(async (tx) => {
    await holdLaunched(tx, address.tokenHash);
    const found = await findScormSession(tx, address);
    if (found.status !== 'open' || found.session.finished) {
      return found;
    }
    const { session } = found;
    const opened = {
      base: session.live ?? session.base ?? null,
      live: null,
      applied: 0,
      page: session.page + 1,
      secondsBefore: session.secondsBefore + session.unreportedSeconds,
      unreportedSeconds: 0,
    };
    await tx
      .update(scormAttempts)
      .set({ ...opened, openedAt: sql`now()` })
      .where(eq(scormAttempts.attemptId, session.attemptId));
    return { status: 'open', session: { ...session, ...opened, elapsedSeconds: 0 } };
  });
}
