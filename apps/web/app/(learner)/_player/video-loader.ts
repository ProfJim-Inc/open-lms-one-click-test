import type { LaunchResponse } from '@open-lms/contracts';
import { mediaAddress, renewPlayback } from '../_client/learner-api';
import { resumeAt } from './resume-at';
import type { SessionFlags } from './session-types';
import { keepUploadedVideo, type UploadedVideo } from './uploaded-video';

/**
 * Gets the video into the browser's player: at the start, after it broke, and from the new
 * address of an uploaded file. The browser forgets the place, the speed and whether it was
 * playing each time it loads, so they are kept here.
 */

const SLOW_AFTER_MS = 15_000;
// Whoever waited longer than this has likely turned to something else: no sudden sound then.
const GAVE_UP_AFTER_MS = 120_000;

export const later = (run: () => void, ms: number): (() => void) => {
  const timer = window.setTimeout(run, ms);
  return () => window.clearTimeout(timer);
};

export interface LoaderHooks {
  flag(flags: Partial<SessionFlags>): void;
  /** The player is about to load something else: count the play time up to now. */
  leaving(): void;
  /** Settles once the last report is answered: it may still carry the place in the old file. */
  saved(): Promise<unknown>;
}

export class VideoLoader {
  /** Null while the address is the author's own, which stays the same. */
  readonly uploaded: UploadedVideo | null;
  private cancelSlow: () => void = () => undefined;
  private everLoaded = false;
  private loading = true;
  /** What the learner wants. The browser pauses by itself when a video breaks. */
  private playOnceLoaded = true;
  /** Since when no video comes, and the learner has not asked for it again. */
  private lostAt: number | null = null;
  /** Where to go on once loaded; null for the place the server keeps. */
  private restartAt: number | null = null;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly launch: LaunchResponse,
    private readonly hooks: LoaderHooks,
  ) {
    this.uploaded = this.keepUploaded();
    this.watchLoading();
  }

  positionSeconds(): number {
    const now = this.everLoaded ? this.video.currentTime : this.launch.resumePositionSeconds;
    return this.restartAt ?? now;
  }

  playing(): boolean {
    return !this.video.paused && !this.video.ended;
  }

  /** The browser knows the video now: go to the place, and play if it was playing. */
  loaded(): void {
    this.everLoaded = true;
    this.loading = false;
    this.cancelSlow();
    this.hooks.flag({ slow: false });
    const at = this.restartAt ?? resumeAt(this.launch, this.video.duration);
    this.restartAt = null;
    if (at > 0) {
      this.video.currentTime = at;
    }
    if (this.lostAt !== null && Date.now() - this.lostAt > GAVE_UP_AFTER_MS) {
      this.playOnceLoaded = false;
    }
    if (this.playOnceLoaded) {
      void this.play();
    } else {
      this.lostAt = null;
    }
  }

  started(): void {
    this.playOnceLoaded = true;
    if (this.loading) {
      // Pressed by the learner. Its own start comes after loading, and may break again at once.
      this.lostAt = null;
    }
    this.uploaded?.started();
  }

  flowing(): void {
    this.lostAt = null;
    this.uploaded?.flowing();
  }

  /** Paused or ended. While it loads, that is the browser's doing and not the learner's. */
  rested(): void {
    this.uploaded?.rested();
    if (!this.loading) {
      this.playOnceLoaded = false;
    }
  }

  /** The learner asked for another try. */
  again(): void {
    this.playOnceLoaded = true;
    this.lostAt = null;
    this.hooks.flag({ broken: null, slow: false });
    if (this.uploaded === null) {
      this.holdPlace();
      this.video.load();
    } else {
      this.uploaded.retry();
    }
  }

  broke(): void {
    this.cancelSlow();
    this.holdPlace();
    this.lostAt ??= Date.now();
    if (this.uploaded?.broke(this.everLoaded) !== true) {
      this.hooks.flag({ broken: this.everLoaded ? 'interrupted' : 'cannot_play' });
    }
  }

  stop(): void {
    this.cancelSlow();
    this.playOnceLoaded = false;
    this.uploaded?.stop();
  }

  private keepUploaded(): UploadedVideo | null {
    const { playback, attempt, launchId } = this.launch;
    if (playback === null) {
      return null;
    }
    return keepUploadedVideo(playback, {
      ask: () => this.hooks.saved().then(() => renewPlayback(attempt.attemptId, launchId)),
      later,
      now: Date.now,
      playing: () => this.playing(),
      move: (next, another) => this.move(mediaAddress(next), another),
      slow: () => this.hooks.flag({ slow: true }),
      lost: () => {
        this.lostAt ??= Date.now();
        this.hooks.flag({ broken: 'interrupted' });
      },
      refused: (stopped) => this.hooks.flag({ refused: stopped }),
    });
  }

  private holdPlace(): void {
    if (!this.loading) {
      this.restartAt = this.video.currentTime;
    }
    this.loading = true;
    this.video.defaultPlaybackRate = this.video.playbackRate;
  }

  private move(address: string, another: boolean): void {
    this.hooks.leaving();
    this.holdPlace();
    if (another) {
      this.restartAt = 0;
    }
    this.hooks.flag({ broken: null });
    this.video.src = address;
    this.watchLoading();
  }

  private async play(): Promise<void> {
    try {
      await this.video.play();
    } catch (reason) {
      // A browser may refuse to start by itself; its own play button is right there.
      if (reason instanceof DOMException && reason.name === 'NotAllowedError') {
        this.playOnceLoaded = false;
      }
    }
  }

  private watchLoading(): void {
    this.cancelSlow();
    this.cancelSlow = later(() => this.hooks.flag({ slow: this.loading }), SLOW_AFTER_MS);
  }
}
