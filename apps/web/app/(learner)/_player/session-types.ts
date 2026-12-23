import type { ReporterView, Stopped } from './reporter';

export interface SessionFlags {
  /** The video reached its end. */
  ended: boolean;
  /** The speed is above normal, where only real time counts. */
  fast: boolean;
  /** Nothing has loaded after a while. */
  slow: boolean;
  /** `cannot_play`: it failed before anything loaded. `interrupted`: it failed part way. */
  broken: 'cannot_play' | 'interrupted' | null;
  /** An uploaded video may not be loaded any more, and why. */
  refused: Stopped | null;
}

export interface SessionHooks {
  show(view: ReporterView): void;
  flag(flags: Partial<SessionFlags>): void;
  /** The play time the server holds for this attempt now; null when it cannot be read. */
  serverTotal(): Promise<number | null>;
}

export interface VideoSession {
  /** After signing in again: send the figures the server refused. Settles once it answers. */
  resume(): Promise<void>;
  /** Load the video again from where it broke. */
  reload(): void;
  /** Another tab is taking the course over: pause and save. */
  release(): Promise<void>;
  /** The page is going: save, then stop listening. Settles once the last report is answered. */
  dispose(): Promise<void>;
}
