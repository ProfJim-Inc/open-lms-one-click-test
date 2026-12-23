import {
  canRetry,
  OFFLINE_AFTER,
  type PlayerEvent,
  reasonFor,
  type StopReason,
  waitAfter,
} from './answers.js';
import { bytesOf, CallQueue, type Chunk, type SetCall } from './queue.js';

export interface Answer {
  status: number;
  /** The error's code, when the server refused. */
  code?: string;
  applied?: number;
  finished?: boolean;
}

export interface SenderOptions {
  /** Which opening of the launch's page this is, as the server counts them. */
  page: number;
  /** Sends a commit. Rejects when the server cannot be reached. */
  post: (body: string, options: { leaving: boolean }) => Promise<Answer>;
  notify: (event: PlayerEvent) => void;
  wait: (milliseconds: number) => Promise<void>;
}

// The server takes 1 MB. A page that is going away may have about 64 KiB on its way at a time.
const MAX_BYTES = 900_000;
const MAX_LEAVING_BYTES = 60_000;
/**
 * Gets the content's calls to the server, in order and at least once: the server counts them,
 * so one that comes twice is applied once. Content is never kept waiting.
 */
export class Sender {
  private readonly queue = new CallQueue();
  private sending = false;
  private leaving = false;
  private finishing = false;
  private finished = false;
  private failures = 0;
  private leavingBytes = 0;
  private stopped: StopReason | undefined;

  constructor(private readonly options: SenderOptions) {}

  add(call: SetCall): void {
    this.queue.add(call);
  }

  /** The content committed or finished. Throws once nothing can be saved, so it is told. */
  commit(finish: boolean): void {
    if (this.stopped !== undefined) {
      throw new Error(`this player stopped: ${this.stopped}`);
    }
    this.queue.commit();
    this.finishing ||= finish;
    if (this.leaving) {
      this.sendLeaving();
    } else {
      void this.flush();
    }
  }

  /**
   * The content keeps more than the server takes, so its commit was refused. What it committed
   * before is still sent, and the rest once a commit fits again.
   */
  hold(): void {
    this.queue.hold();
    this.options.notify({ event: 'stopped', reason: 'too_large' });
  }

  /** Sends what is waiting, one request at a time, until nothing is. */
  async flush(): Promise<void> {
    if (this.sending) {
      return;
    }
    this.sending = true;
    while (this.hasWork()) {
      await this.sendNext();
    }
    this.sending = false;
  }

  /** The page may be about to go. What is waiting is sent now, whatever is on its way already. */
  leave(gone: boolean): void {
    // A page that goes is told so first and that it is hidden after: the second must not undo it.
    this.leaving ||= gone;
    this.sendLeaving();
  }

  /** The page came back after all. */
  comeBack(): void {
    this.leaving = false;
    void this.flush();
  }

  private hasWork(): boolean {
    const waiting = this.queue.size > 0 || this.finishing;
    return waiting && !this.finished && this.stopped === undefined;
  }

  private bodyOf({ last, ...chunk }: Chunk): string {
    const { page } = this.options;
    return JSON.stringify({ page, ...chunk, end: this.finishing && last ? 'finish' : 'commit' });
  }

  private async sendNext(): Promise<void> {
    const answer = await this.options
      .post(this.bodyOf(this.queue.next(MAX_BYTES)), { leaving: false })
      .catch((): Answer => ({ status: 503 }));
    if (!canRetry(answer.status)) {
      this.take(answer);
      return;
    }
    this.failures += 1;
    if (this.failures === OFFLINE_AFTER) {
      this.options.notify({ event: 'stopped', reason: 'offline' });
    }
    await this.options.wait(waitAfter(this.failures));
  }

  private sendLeaving(): void {
    if (!this.hasWork()) {
      return;
    }
    const sure = this.queue.next(MAX_LEAVING_BYTES - this.leavingBytes);
    if (sure.last || sure.calls.length > 0) {
      this.sendOnce(this.bodyOf(sure), true);
    }
    // A browser may drop this one with the page, but it is the only way out for the rest.
    if (!sure.last) {
      this.sendOnce(this.bodyOf(this.queue.next(MAX_BYTES)), false);
    }
  }

  private sendOnce(body: string, leaving: boolean): void {
    const bytes = leaving ? bytesOf(body) : 0;
    this.leavingBytes += bytes;
    this.options
      .post(body, { leaving })
      .then((answer) => {
        if (!canRetry(answer.status)) {
          this.take(answer);
        }
      })
      .catch(() => {
        // Refused by the browser rather than lost: other pages share the same allowance.
        if (leaving) {
          this.sendOnce(body, false);
        }
      })
      .finally(() => {
        this.leavingBytes -= bytes;
      });
  }

  private take({ status, code, applied, finished }: Answer): void {
    if (this.finished || this.stopped !== undefined) {
      return;
    }
    if (status === 413 && this.queue.narrow()) {
      this.options.notify({ event: 'stopped', reason: 'too_large' });
      return;
    }
    if (status !== 200 || applied === undefined) {
      this.stopped = reasonFor(code);
      this.options.notify({ event: 'stopped', reason: this.stopped });
      return;
    }
    this.failures = 0;
    this.queue.confirm(applied);
    this.finished = finished === true;
    this.options.notify({ event: this.finished ? 'finished' : 'saved' });
  }
}
