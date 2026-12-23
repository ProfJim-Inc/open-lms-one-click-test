import { type RequestHandler, type Response } from 'express';
import {
  changeCmi5Session,
  type Cmi5Changes,
  type Cmi5LaunchSession,
  type Cmi5Refusal,
  type Database,
  findCmi5Session,
  type Transaction,
} from '@open-lms/db';
import { cmi5 } from '@open-lms/standards';
import { ApiError } from '../../errors.js';
import { type AtOnce } from '../../scorm/content/at-once.js';

/** How long after its last statement a session still takes what was already on its way. */
export const GRACE_SECONDS = 60;

/** A launch whose content may go on, in the standards library's terms. */
export interface Caller {
  session: Cmi5LaunchSession;
  registration: cmi5.Cmi5Registration;
  course: cmi5.Cmi5Course;
  grant: cmi5.Cmi5FetchGrant;
  now: number;
}

const REFUSED: Record<Cmi5Refusal, () => ApiError> = {
  not_enrolled: () => new ApiError('not_enrolled', 'You are not enrolled in this course'),
  not_published: () =>
    new ApiError('course_not_published', 'This course is not available right now'),
  deactivated: () => new ApiError('deactivated', 'This account is deactivated'),
};

/** Whether the launch is still its registration's newest, and its content has not finished. */
export const isOpen = ({ record, launchId: sessionId }: Cmi5LaunchSession, now: number) =>
  cmi5.cmi5SessionOpen(record as cmi5.Cmi5Registration, {
    sessionId,
    now,
    graceSeconds: GRACE_SECONDS,
  });

const launchOver = () =>
  new ApiError('unauthenticated', 'This launch is over. Open the course again.');

async function permit(
  session: Cmi5LaunchSession | undefined,
  authorization: string | undefined,
): Promise<Caller> {
  const now = Date.now();
  const checked = await cmi5.authorizeCmi5Request(
    session?.grant as cmi5.Cmi5FetchGrant | undefined,
    { authorization, now, sessionOpen: session !== undefined && isOpen(session, now) },
  );
  if (!session || !checked.ok) {
    throw launchOver();
  }
  if (session.refusal) {
    throw REFUSED[session.refusal]();
  }
  return {
    session,
    registration: session.record as cmi5.Cmi5Registration,
    course: session.structure as cmi5.Cmi5Course,
    grant: checked.grant,
    now,
  };
}

/** One request from content that has been let in. */
export interface Sent {
  /** The launch as it was when the request came. */
  caller: Caller;
  /** Asks again with the attempt held, then stores what `decide` changes. */
  change: <T>(
    decide: (caller: Caller, tx: Transaction) => Promise<{ answer: T; changes?: Cmi5Changes }>,
  ) => Promise<T>;
}

/** What content has sent: only behind `letIn`. */
export const sentOf = (res: Response): Sent => res.locals.sent as Sent;

/** Lets in requests that carry a launch's token. No body is read for any other. */
export function letIn(db: Database, turns: AtOnce): RequestHandler {
  return async (req, res, next) => {
    const authorization = req.get('authorization');
    const grantId = cmi5.cmi5AuthorizationGrantId(authorization);
    if (grantId === undefined) {
      throw launchOver();
    }
    const caller = await turns(grantId, async () =>
      permit(await findCmi5Session(db, grantId), authorization),
    );
    const sent: Sent = {
      caller,
      change: (decide) =>
        turns(grantId, () =>
          changeCmi5Session(db, grantId, async (session, tx) =>
            decide(await permit(session, authorization), tx),
          ),
        ),
    };
    res.locals.sent = sent;
    next();
  };
}
