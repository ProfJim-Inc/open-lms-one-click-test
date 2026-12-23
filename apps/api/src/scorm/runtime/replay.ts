import { type ScormSession, type ScormVersionName } from '@open-lms/db';
import { type LaunchSettings } from '../package/manifest.js';
import { type Outcome, type Runtime, type SetCall } from './types.js';
import { scorm12 } from './v12.js';
import { scorm2004 } from './v2004.js';

const runtimeOf = (version: ScormVersionName): Runtime<unknown> =>
  (version === '1.2' ? scorm12 : scorm2004) as Runtime<unknown>;

export const settingsOf = (session: ScormSession): LaunchSettings =>
  session.settings as unknown as LaunchSettings;

/** Where a session is now, as what to open it with and what to set after that. */
export function sessionSoFar(session: ScormSession): { stored: unknown; calls: SetCall[] } {
  return session.live === null
    ? { stored: session.base, calls: [] }
    : runtimeOf(session.scormVersion).reopen(session.live);
}

export interface ReplayOptions {
  /** Whether the session ends after the calls. */
  finish: boolean;
  /** The most the state may take, as JSON. */
  maxBytes: number;
}

export type ReplayResult =
  | { status: 'ran'; state: unknown; base: unknown; result: Outcome; refusedCalls: number }
  | { status: 'refused' | 'too_large' };

/**
 * Runs the content's calls through the library, on top of everything the session committed
 * before, and gives the state to store. The library's rules decide, not the browser's word.
 */
export function replay(
  session: ScormSession,
  calls: readonly SetCall[],
  { finish, maxBytes }: ReplayOptions,
): ReplayResult {
  const runtime = runtimeOf(session.scormVersion);
  const settings = settingsOf(session);
  const { learner, elapsedSeconds } = session;
  const before = sessionSoFar(session);
  const running = runtime.open({ settings, learner, stored: before.stored, elapsedSeconds });
  before.calls.forEach((call) => running.set(call));
  const taken = calls.filter((call) => running.set(call));
  const open = running.end('commit');
  const state = finish ? running.end('finish') : open;
  if (open === undefined || state === undefined) {
    return { status: 'refused' };
  }
  if (Buffer.byteLength(JSON.stringify(state)) > maxBytes) {
    return { status: 'too_large' };
  }
  const set = new Set(taken.map((call) => call.element));
  const given = session.base === null ? null : runtime.stillGiven(session.base, set);
  const at = { finished: finish, elapsedSeconds, open, given };
  const result = runtime.outcome(state, settings, at);
  const refusedCalls = calls.length - taken.length;
  return { status: 'ran', state, base: given, result, refusedCalls };
}

/** Whether a launch goes on with data an earlier one left, by its version's rules. */
export const carriesOn = (version: ScormVersionName, state: unknown): boolean =>
  runtimeOf(version).carriesOn(state);
