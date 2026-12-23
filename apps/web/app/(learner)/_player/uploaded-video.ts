import type { Playback } from '@open-lms/contracts';
import { isTransient, type ClientFailure, type ClientResult } from '../_client/learner-api';
import type { Stopped } from './reporter';

/**
 * Keeps an uploaded video playing. Its address works for a while only, and stops at once when
 * the learner may no longer watch or the file is replaced. This decides when to ask for a new
 * one and whether the player moves to it; the session does the moving.
 */

export interface UploadedVideoWorld {
  ask(): Promise<ClientResult<Playback>>;
  /** Runs `run` after `ms`; the answer cancels it. */
  later(run: () => void, ms: number): () => void;
  now(): number;
  playing(): boolean;
  /** Load from here. `another`: it is a different file, so the place in the old one is gone. */
  move(playback: Playback, another: boolean): void;
  /** Nothing loads although the learner may watch: a slow connection, or none. */
  slow(): void;
  /** The video broke and no new address could be had. */
  lost(): void;
  refused(stopped: Stopped): void;
}

export interface UploadedVideo {
  /** The learner pressed play, or it started by itself. */
  started(): void;
  /** The player ran out of video and waits for more. */
  waiting(): void;
  /** Video is coming again. */
  flowing(): void;
  /** Paused or ended: nobody waits for more. */
  rested(): void;
  /**
   * The player gave up on the address. False when a new one has just failed as well: then it is
   * loaded again later, unless nothing of the video ever loaded.
   */
  broke(everLoaded: boolean): boolean;
  /** The learner asked for another try: load again even if the address still works. */
  retry(): void;
  /** The connection or the sign-in is back: load again if anything was held up by that. */
  online(): void;
  stop(): void;
}

const MILLISECONDS = 1000;
const RENEW_BEFORE_END_MS = 60_000;
const STALLED_AFTER_MS = 15_000;
const BROKE_AGAIN_WITHIN_MS = 30_000;
const BACKOFF_MS = [5000, 10_000, 20_000, 30_000];
// The LMS answers and the file does not come, as when its storage is down.
const RELOAD_AFTER_MS = [5000, 15_000, 30_000, 60_000, 120_000, 300_000];

const nth = (waits: readonly number[], index: number): number =>
  waits[Math.min(index, waits.length - 1)] ?? 0;

class AddressKeeper implements UploadedVideo {
  private videoId: string;
  private renewAt = 0;
  private renewal: (() => void) | null = null;
  private stall: (() => void) | null = null;
  private asking = false;
  private broken = false;
  private stalled = false;
  private forced = false;
  private failures = 0;
  private reloads = 0;
  /** When it last broke after it had played, or was given a new address. */
  private triedAt = Number.NEGATIVE_INFINITY;
  private dead = false;

  constructor(
    playback: Playback,
    private readonly world: UploadedVideoWorld,
  ) {
    this.videoId = playback.videoId;
    this.keep(playback);
  }

  started(): void {
    if (this.broken) {
      // Pressed in vain: the next try to get a new address stays where it is.
      return;
    }
    this.renewIn(Math.max(0, this.renewAt - this.world.now()));
  }

  waiting(): void {
    this.stall ??= this.world.later(() => {
      this.stalled = true;
      void this.ask();
    }, STALLED_AFTER_MS);
  }

  flowing(): void {
    const recovered = this.broken;
    this.broken = false;
    this.rested();
    if (recovered) {
      this.started();
    }
  }

  rested(): void {
    this.stall?.();
    this.stall = null;
    this.stalled = false;
  }

  broke(everLoaded: boolean): boolean {
    const now = this.world.now();
    const waitsAlready = this.broken;
    this.broken = true;
    this.rested();
    if (now - this.triedAt < BROKE_AGAIN_WITHIN_MS) {
      if (!waitsAlready) {
        this.reloadLater(everLoaded);
      }
      return false;
    }
    this.triedAt = now;
    this.reloads = 0;
    void this.ask();
    return true;
  }

  retry(): void {
    this.forced = true;
    this.reloads = 0;
    void this.ask();
  }

  online(): void {
    if (this.broken || this.failures > 0 || this.stall !== null) {
      this.retry();
    }
  }

  stop(): void {
    this.dead = true;
    this.renewal?.();
    this.rested();
  }

  private keep({ expiresInSeconds }: Playback): void {
    const lasts = expiresInSeconds * MILLISECONDS;
    this.renewAt = this.world.now() + Math.max(lasts - RENEW_BEFORE_END_MS, lasts / 2);
  }

  /**
   * Only while it plays, or is broken: a paused player asks when the learner comes back to it.
   */
  private renewIn(ms: number): void {
    this.renewal?.();
    this.renewal = this.world.later(() => {
      this.renewal = null;
      if (this.broken || this.world.playing()) {
        void this.ask();
      }
    }, ms);
  }

  private reloadLater(everLoaded: boolean): void {
    if (everLoaded) {
      this.renewIn(nth(RELOAD_AFTER_MS, this.reloads));
      this.reloads += 1;
    } else {
      this.renewal?.();
      this.renewal = null;
    }
  }

  private async ask(): Promise<void> {
    if (this.asking || this.dead) {
      return;
    }
    this.asking = true;
    const result = await this.world.ask();
    this.asking = false;
    if (this.dead) {
      return;
    }
    if (result.ok) {
      this.took(result.data);
    } else {
      this.missed(result.failure);
    }
  }

  private took(playback: Playback): void {
    const another = playback.videoId !== this.videoId;
    const due = this.world.now() >= this.renewAt;
    const needed = another || due || this.forced || this.broken;
    this.failures = 0;
    this.forced = false;
    if (!needed) {
      // The address is fine and the connection is slow: starting over would only cost more.
      if (this.stalled) {
        this.world.slow();
      }
      this.started();
      return;
    }
    this.videoId = playback.videoId;
    this.keep(playback);
    this.triedAt = this.world.now();
    this.flowing();
    this.world.move(playback, another);
  }

  private missed(failure: ClientFailure): void {
    if (!isTransient(failure)) {
      this.world.refused({ code: failure.code, requestId: failure.requestId });
      return;
    }
    const wait = nth(BACKOFF_MS, this.failures);
    this.failures += 1;
    this.forced = false;
    if (this.broken) {
      this.world.lost();
    } else if (this.stalled) {
      this.world.slow();
    }
    this.renewIn(wait);
  }
}

export function keepUploadedVideo(playback: Playback, world: UploadedVideoWorld): UploadedVideo {
  return new AddressKeeper(playback, world);
}
