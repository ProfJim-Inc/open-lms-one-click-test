import type { LaunchResponse } from '@open-lms/contracts';
import { sendProgress } from '../_client/learner-api';
import { createReporter, type PlayerReading, type Reporter, type ReporterWorld } from './reporter';
import type { SessionFlags, SessionHooks, VideoSession } from './session-types';
import { later, VideoLoader } from './video-loader';
import { createWatchMeter, type PlaySample, type WatchMeter } from './watch-meter';

/**
 * One playing of a video: listens to the browser's own player, counts the play time, and has
 * the reporter tell the server. It draws nothing; the page shows what `show` and `flag` say.
 */

const MILLISECONDS = 1000;

class Session implements VideoSession {
  private readonly meter: WatchMeter;
  private readonly reporter: Reporter;
  private readonly undo: (() => void)[] = [];
  private readonly loader: VideoLoader;
  private lastSend: Promise<unknown> = Promise.resolve();
  private restedAt: number | null = null;
  private played = false;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly launch: LaunchResponse,
    private readonly hooks: SessionHooks,
  ) {
    this.meter = createWatchMeter(launch.attempt.timeSpentSeconds);
    const { attempt, reportEverySeconds } = launch;
    this.reporter = createReporter({ attempt, everySeconds: reportEverySeconds }, this.world());
    this.loader = new VideoLoader(video, launch, {
      flag: (flags) => this.hooks.flag(flags),
      leaving: () => this.meter.rest(this.sample()),
      saved: () => this.lastSend,
    });
    this.listen();
    if (video.readyState > 0) {
      this.loader.loaded();
    }
  }

  async resume(): Promise<void> {
    this.hooks.flag({ refused: null });
    this.loader.uploaded?.online();
    this.reporter.resume();
    await this.lastSend;
  }

  reload(): void {
    this.loader.again();
  }

  async release(): Promise<void> {
    this.loader.stop();
    this.meter.rest(this.sample());
    this.video.pause();
    this.reporter.leaving();
    await this.lastSend;
  }

  async dispose(): Promise<void> {
    this.undo.forEach((stop) => stop());
    this.loader.stop();
    this.leave();
    this.reporter.stop();
    await this.lastSend;
  }

  private world(): ReporterWorld {
    return {
      send: (report) => {
        const { launchId, attempt } = this.launch;
        const sending = sendProgress(attempt.attemptId, { launchId, ...report });
        this.lastSend = sending;
        return sending;
      },
      later,
      jitter: Math.random,
      reading: () => this.reading(),
      adopt: (total) => this.meter.adopt(total),
      show: (view) => this.hooks.show(view),
    };
  }

  private reading(): PlayerReading {
    // Counted up to this instant, so the report and the position belong together.
    this.count();
    return {
      positionSeconds: this.loader.positionSeconds(),
      watchedSeconds: this.meter.total(),
      playing: this.loader.playing(),
      visible: document.visibilityState === 'visible',
    };
  }

  private on(target: EventTarget, type: string, handle: (event: Event) => void): void {
    target.addEventListener(type, handle);
    this.undo.push(() => target.removeEventListener(type, handle));
  }

  private listen(): void {
    const { video } = this;
    this.on(video, 'loadedmetadata', () => this.loader.loaded());
    this.on(video, 'play', () => this.loader.started());
    this.on(video, 'playing', () => this.onPlaying());
    this.on(video, 'timeupdate', () => this.count());
    this.on(video, 'ratechange', () => this.onRate());
    this.on(video, 'seeking', () => this.meter.rest());
    this.on(video, 'seeked', () => this.count());
    this.on(video, 'waiting', () => this.onWaiting());
    this.on(video, 'pause', () => this.onRested({}));
    this.on(video, 'ended', () => this.onRested({ ended: true }));
    this.on(video, 'error', () => this.onError());
    this.on(document, 'visibilitychange', () => this.onVisibility());
    this.on(window, 'pagehide', () => this.leave());
    this.on(window, 'pageshow', (event) => this.onShown(event));
    this.on(window, 'online', () => this.onOnline());
  }

  private sample(): PlaySample {
    return { position: this.video.currentTime, rate: this.video.playbackRate, now: Date.now() };
  }

  private count(): void {
    if (this.loader.playing() && !this.video.seeking) {
      this.meter.sample(this.sample());
    }
  }

  private onWaiting(): void {
    this.meter.rest(this.sample());
    this.loader.uploaded?.waiting();
  }

  private onPlaying(): void {
    this.played = true;
    this.loader.flowing();
    this.meter.sample(this.sample());
    this.reporter.wake();
    this.askAfterALongRest();
    this.hooks.flag({ ended: false, broken: null, slow: false });
  }

  /** Opened elsewhere during the pause? Then the server says so now, not one beat from now. */
  private askAfterALongRest(): void {
    const rested = this.restedAt === null ? 0 : Date.now() - this.restedAt;
    this.restedAt = null;
    if (rested > this.launch.reportEverySeconds * MILLISECONDS) {
      this.reporter.now();
    }
  }

  private onRate(): void {
    this.count();
    this.hooks.flag({ fast: this.video.playbackRate > 1 });
  }

  private onRested(flags: Partial<SessionFlags>): void {
    this.loader.rested();
    this.onStopped(flags);
  }

  private onStopped(flags: Partial<SessionFlags>): void {
    this.meter.rest(this.sample());
    this.hooks.flag(flags);
    if (this.played) {
      this.restedAt ??= Date.now();
      this.reporter.now();
    }
  }

  private onError(): void {
    this.onStopped({ slow: false });
    this.loader.broke();
  }

  private onVisibility(): void {
    if (document.visibilityState === 'hidden') {
      this.leave();
    } else {
      this.back();
    }
  }

  private onShown(event: Event): void {
    if ((event as PageTransitionEvent).persisted) {
      this.back();
    }
  }

  private onOnline(): void {
    this.reporter.online();
    this.loader.uploaded?.online();
    this.back();
  }

  /** The tab is hidden or the page is going: this may be the last chance to save. */
  private leave(): void {
    this.count();
    if (this.played) {
      this.reporter.leaving();
    }
  }

  /** Back in view: the course may have been played elsewhere meanwhile. */
  private back(): void {
    this.reporter.wake();
    void this.hooks.serverTotal().then((total) => {
      if (total !== null) {
        this.meter.adopt(total);
      }
    });
  }
}

export function startVideoSession(
  video: HTMLVideoElement,
  launch: LaunchResponse,
  hooks: SessionHooks,
): VideoSession {
  return new Session(video, launch, hooks);
}

export type { SessionFlags, SessionHooks, VideoSession } from './session-types';
