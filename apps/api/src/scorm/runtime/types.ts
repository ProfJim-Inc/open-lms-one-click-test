import { type scorm } from '@open-lms/standards';
import { type LaunchSettings } from '../package/manifest.js';

export interface Learner {
  id: string;
  name: string;
}

/** One `SetValue` the content made and its page accepted. */
export interface SetCall {
  element: string;
  value: string;
}

/** What an attempt on SCORM content is worth to the LMS, the same for both versions. */
export interface Outcome {
  completed: boolean;
  /** Unknown too when the content was only given it back from an earlier round. */
  success: scorm.ScormSuccess;
  /** Whether the content itself said in this round that it is done, or how it went. */
  settled: boolean;
  scoreRaw: number | null;
  scoreScaled: number | null;
  /** Share done, 0 to 1, when the content says. */
  progress: number | null;
  totalTimeSeconds: number;
  /** Time of a session still open that is not in the total, because the content reports none. */
  unreportedSeconds: number;
}

/** Where a session stands when its state is taken. */
export interface Moment<S> {
  finished: boolean;
  elapsedSeconds: number;
  /** The state as the content left it, before what the LMS does when a session ends. */
  open: S;
  /** The data of an earlier round, as `stillGiven` leaves it, or null when there was none. */
  given: S | null;
}

/** One session of one SCO, as the library runs it. `S` is the library's own stored state. */
export interface Session<S> {
  set(call: SetCall): boolean;
  /** The state after a commit or the final call, or undefined when the library refused it. */
  end(how: 'commit' | 'finish'): S | undefined;
}

export interface SessionStart<S> {
  settings: LaunchSettings;
  learner: Learner;
  stored: S | null;
  /** How long ago the session opened. */
  elapsedSeconds: number;
}

export interface Runtime<S> {
  open(start: SessionStart<S>): Session<S>;
  /**
   * A state saved in the middle of a session, split so that opening it again changes nothing:
   * opening adds the pending session time to the total and forgets the exit, so both are taken
   * out and set again as the content set them.
   */
  reopen(live: S): { stored: S; calls: SetCall[] };
  outcome(state: S, settings: LaunchSettings, at: Moment<S>): Outcome;
  /**
   * The data a round was given, with every status blank that its content set itself. A status
   * that is left was only given back, so it says nothing of this round.
   */
  stillGiven(given: S, set: ReadonlySet<string>): S;
  /** Whether the next launch goes on with this data, or starts a new attempt. */
  carriesOn(state: S): boolean;
}
