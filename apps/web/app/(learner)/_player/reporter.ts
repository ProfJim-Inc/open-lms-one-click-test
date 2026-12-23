import type { AttemptProgress, ProgressReportBody } from '@open-lms/contracts';
import { isTransient, type ClientFailure, type ClientResult } from '../_client/learner-api';

/**
 * Tells the server how far a video has played, and keeps what the server answered. The player
 * shows only that answer. Every report carries the whole play time so far, so one that is lost,
 * late or sent twice changes nothing: the next one says it all again.
 */

/** What a report says; the session adds which launch it comes from. */
export type ReportFigures = Omit<ProgressReportBody, 'launchId'>;

export interface PlayerReading {
  positionSeconds: number;
  /** The play-time count: the whole attempt so far. */
  watchedSeconds: number;
  playing: boolean;
  /** False while the tab is in the background. */
  visible: boolean;
}

export interface Stopped {
  /** `unauthenticated` can be resumed; anything else ends the player. */
  code: string;
  requestId: string | null;
}

export interface ReporterView {
  /** The server's latest word on the attempt. */
  server: AttemptProgress;
  /** A report failed and will be sent again: "Not saved yet. Trying again." */
  retrying: boolean;
  stopped: Stopped | null;
}

export interface ReporterWorld {
  send(report: ReportFigures): Promise<ClientResult<AttemptProgress>>;
  /** Runs `run` after `ms`; the answer cancels it. */
  later(run: () => void, ms: number): () => void;
  /** 0 to 1, to spread retries out. */
  jitter(): number;
  reading(): PlayerReading;
  adopt(serverTotal: number): void;
  show(view: ReporterView): void;
}

export interface Reporter {
  /** The video started playing, or the tab came back: make sure the next report is planned. */
  wake(): void;
  /** Report now: the video paused or ended. */
  now(): void;
  /** Report at once, even beside one in flight: the tab is hidden or the page is going away. */
  leaving(): void;
  /** The connection is back: do not wait out the retry delay. */
  online(): void;
  /** After signing in again: send the same attempt's figures once more. */
  resume(): void;
  stop(): void;
}

export const UNAUTHENTICATED = 'unauthenticated';
const MAX_SECONDS = 86_400;
const MILLISECONDS = 1000;
const BACKOFF_SECONDS = [2, 4, 8, 16, 30];
const JITTER_SHARE = 0.25;
// Below this the server and the player agree.
const EPSILON = 0.05;
// Answers in a row that credit nothing before a paused player stops asking.
const MAX_STALLED = 2;

const clamp = (seconds: number): number => Math.min(MAX_SECONDS, Math.max(0, seconds));
const same = (a: ReportFigures, b: ReportFigures | null): boolean =>
  a.positionSeconds === b?.positionSeconds && a.watchedSeconds === b.watchedSeconds;

function furtherAlong(held: AttemptProgress, answer: AttemptProgress): AttemptProgress {
  if (held.completedAt !== null) {
    return held;
  }
  const ahead = answer.completedAt !== null || answer.timeSpentSeconds >= held.timeSpentSeconds;
  return ahead ? answer : held;
}

class ProgressReporter implements Reporter {
  private server: AttemptProgress;
  private stopped: Stopped | null = null;
  private lastSent: ReportFigures | null = null;
  private cancel: (() => void) | null = null;
  private inFlight = 0;
  private failures = 0;
  private stalled = 0;
  private again = false;
  private dead = false;

  constructor(
    attempt: AttemptProgress,
    private readonly everySeconds: number,
    private readonly world: ReporterWorld,
  ) {
    this.server = attempt;
  }

  wake(): void {
    this.stalled = 0;
    if (this.cancel === null && this.inFlight === 0) {
      this.plan();
    }
  }

  now(): void {
    // While a retry is waiting, it will carry these figures.
    if (this.failures === 0 || this.cancel === null) {
      this.report(false);
    }
  }

  leaving(): void {
    this.report(true);
  }

  online(): void {
    if (this.failures > 0 && this.inFlight === 0) {
      this.report(false);
    }
  }

  resume(): void {
    if (this.stopped?.code === UNAUTHENTICATED) {
      this.stopped = null;
      this.report(false);
    }
  }

  stop(): void {
    this.dead = true;
    this.clearTimer();
  }

  private quiet(): boolean {
    return this.dead || this.stopped !== null || this.server.completedAt !== null;
  }

  private clearTimer(): void {
    this.cancel?.();
    this.cancel = null;
  }

  private after(seconds: number): void {
    this.clearTimer();
    this.cancel = this.world.later(() => {
      this.cancel = null;
      this.report(false);
    }, seconds * MILLISECONDS);
  }

  private report(urgent: boolean): void {
    if (this.quiet()) {
      return;
    }
    const reading = this.world.reading();
    const body = {
      positionSeconds: clamp(reading.positionSeconds),
      watchedSeconds: clamp(reading.watchedSeconds),
    };
    // Saying the same again adds nothing; one in flight is followed up once it is answered.
    const repeat = same(body, this.lastSent) && this.failures === 0;
    if (urgent ? repeat : this.inFlight > 0) {
      this.again = this.again || !(urgent || repeat);
      return;
    }
    this.clearTimer();
    this.lastSent = body;
    this.inFlight += 1;
    void this.world.send(body).then((result) => this.settle(result));
  }

  private settle(result: ClientResult<AttemptProgress>): void {
    this.inFlight -= 1;
    if (this.quiet()) {
      return;
    }
    if (result.ok) {
      this.saved(result.data);
    } else {
      this.failed(result.failure);
    }
  }

  private saved(answer: AttemptProgress): void {
    const before = this.server.timeSpentSeconds;
    this.server = furtherAlong(this.server, answer);
    this.failures = 0;
    this.stalled = this.server.timeSpentSeconds > before + EPSILON ? 0 : this.stalled + 1;
    this.world.adopt(this.server.timeSpentSeconds);
    this.show(false);
    if (this.quiet() || this.inFlight > 0) {
      this.clearTimer();
      return;
    }
    if (this.again) {
      this.again = false;
      this.report(false);
      return;
    }
    this.plan();
  }

  private failed(failure: ClientFailure): void {
    this.again = false;
    if (!isTransient(failure)) {
      this.clearTimer();
      this.stopped = { code: failure.code, requestId: failure.requestId };
      this.show(false);
      return;
    }
    const step = Math.min(this.failures, BACKOFF_SECONDS.length - 1);
    this.failures += 1;
    this.show(true);
    this.after((BACKOFF_SECONDS[step] ?? 0) * (1 + JITTER_SHARE * this.world.jitter()));
  }

  /** While playing: one beat from now. Paused: once the uncredited time has really passed. */
  private plan(): void {
    this.clearTimer();
    if (this.quiet()) {
      return;
    }
    const reading = this.world.reading();
    if (reading.playing) {
      this.after(this.everySeconds);
      return;
    }
    const behind = clamp(reading.watchedSeconds) - this.server.timeSpentSeconds;
    if (behind > EPSILON && reading.visible && this.stalled < MAX_STALLED) {
      this.after(Math.min(this.everySeconds, Math.max(1, behind)));
    }
  }

  private show(retrying: boolean): void {
    this.world.show({ server: this.server, retrying, stopped: this.stopped });
  }
}

export function createReporter(
  options: { attempt: AttemptProgress; everySeconds: number },
  world: ReporterWorld,
): Reporter {
  return new ProgressReporter(options.attempt, options.everySeconds, world);
}
