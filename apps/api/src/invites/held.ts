import { findAcceptedInvite, findOpenInvite, type Database, type OpenInvite } from '@open-lms/db';
import { type Log } from '../http/request-context.js';
import { hashOf } from './link.js';
import { linkAccepted, linkGone } from './refusals.js';

export interface LinkDeps {
  db: Database;
  log: Log;
}

/**
 * The invite a working link leads to. Any other link is refused with one answer, except one the
 * person already came in through. The token is hashed here and goes no further.
 */
export async function liveInviteOf({ db, log }: LinkDeps, token: string): Promise<OpenInvite> {
  const hash = hashOf(token);
  const found = await findOpenInvite(db, hash, new Date());
  if (found) {
    return found;
  }
  // Asked of every link that does not work, so a wrong one costs what an accepted one does.
  const accepted = await findAcceptedInvite(db, hash);
  if (!accepted) {
    throw linkGone();
  }
  log({ level: 'info', msg: 'invite opened after it was accepted', ...accepted });
  throw linkAccepted();
}
