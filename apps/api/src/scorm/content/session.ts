import { type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  commitScorm,
  type Database,
  openScormPage,
  type ScormAddress,
  type ScormCommitResult,
  type ScormRefusal,
  type ScormSession,
} from '@open-lms/db';
import { ApiError } from '../../errors.js';
import { type Log } from '../../http/request-context.js';
import { readBody } from '../../http/body.js';
import { replay, type ReplayOptions, settingsOf } from '../runtime/replay.js';
import { type SetCall } from '../runtime/types.js';
import { addressOf } from './address.js';
import { type AtOnce } from './at-once.js';
import { type ContentSettings } from './settings.js';

export const MAX_CALLS = 4000;

export interface SessionOptions {
  db: Database;
  settings: ContentSettings;
  atOnce: AtOnce;
  log: Log;
}

const CommitBody = z.strictObject({
  page: z.int().min(0).max(1_000_000_000),
  from: z.int().min(0).max(100_000_000),
  calls: z
    .array(z.strictObject({ element: z.string().max(300), value: z.string().max(100_000) }))
    .max(MAX_CALLS),
  end: z.enum(['commit', 'finish']),
});

type Refused = Exclude<ScormCommitResult['status'], 'stored'>;

const REFUSED: Record<ScormRefusal | Refused, () => ApiError> = {
  no_session: () => new ApiError('not_found', 'This launch is over. Open the course again.'),
  not_enrolled: () => new ApiError('not_enrolled', 'You are not enrolled in this course'),
  not_published: () =>
    new ApiError('course_not_published', 'This course is not available right now'),
  deactivated: () => new ApiError('deactivated', 'This account is deactivated'),
  superseded: () =>
    new ApiError('launch_superseded', 'This course was opened again, so this player stops here'),
  ended: () => new ApiError('conflict', 'This session has finished. Open the course again.'),
  gap: () => new ApiError('conflict', 'Data sent before this never arrived'),
  refused: () => new ApiError('validation_failed', 'The content’s data could not be saved'),
  too_large: () => new ApiError('payload_too_large', 'The content keeps more data than allowed'),
};

function launchOf(settings: ContentSettings, req: Request): ScormAddress {
  const address = addressOf(settings, req);
  if (address === undefined) {
    throw REFUSED.no_session();
  }
  return address;
}

const toPage = (session: ScormSession, { maxStateBytes }: ContentSettings) => ({
  stored: session.base,
  settings: settingsOf(session),
  learner: session.learner,
  launchHref: session.launchHref,
  page: session.page,
  finished: session.finished,
  maxStateBytes,
});

/** Opens the player page's session and gives it what it needs to run the content. */
export function openSession({ db, settings, atOnce }: SessionOptions): RequestHandler {
  return async (req, res) => {
    const address = launchOf(settings, req);
    const found = await atOnce(address.tokenHash, () => openScormPage(db, address));
    if (found.status !== 'open') {
      throw REFUSED[found.status]();
    }
    res.json(toPage(found.session, settings));
  };
}

function parseCommit(body: unknown) {
  const parsed = CommitBody.safeParse(body);
  if (!parsed.success) {
    throw new ApiError('validation_failed', 'Some of the input is not valid');
  }
  return parsed.data;
}

// The page refuses what is over the limit, so its content is told at once. It counts a session it
// ran itself, which can differ by a little: this keeps the server from refusing what it let pass.
const LEEWAY_BYTES = 10_000;

const runOver = (calls: readonly SetCall[], options: ReplayOptions, log: Log) => {
  return (session: ScormSession, skip: number) => {
    const ran = replay(session, calls.slice(skip), options);
    // The page runs the same rules, so this is a fault in one of them, or a hand-made request.
    if (ran.status === 'ran' && ran.refusedCalls > 0) {
      const { attemptId } = session;
      log({ level: 'warn', msg: 'scorm calls refused', attemptId, count: ran.refusedCalls });
    }
    return ran;
  };
};

/** What the content did since the last commit: run through the same library here, and stored. */
export function commitSession({ db, settings, atOnce, log }: SessionOptions): RequestHandler {
  return async (req, res) => {
    const address = launchOf(settings, req);
    const { page, from, calls, end } = parseCommit(await readBody(req, res));
    const finish = end === 'finish';
    const maxBytes = settings.maxStateBytes + LEEWAY_BYTES;
    const run = runOver(calls, { finish, maxBytes }, log);
    const sent = { ...address, page, from, count: calls.length, finish, run };
    const result = await atOnce(address.tokenHash, () => commitScorm(db, sent));
    if (result.status !== 'stored') {
      throw REFUSED[result.status]();
    }
    const { applied, finished, attempt } = result;
    res.json({ applied, finished, completed: attempt.completedAt !== null });
  };
}
