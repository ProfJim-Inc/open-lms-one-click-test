import type { CreateVideoUploadBody, VideoUpload } from '@open-lms/contracts';
import type { Course } from '../../../../_api/course-shape';
import type { Answer, UploadApi } from './api';
import { hasEnded, whatBecameOf, type RunEnd } from './ending';
import { problemWith } from './look';
import { createPace } from './pace';
import { runUpload, type Progress, type RunOptions } from './run';
import { forget, remember, uploadOf } from './same-file';
import { fileProblemText, refusalText, UPLOAD_COPY as C } from './upload-copy';

export type Stage =
  | { kind: 'choosing' }
  | { kind: 'starting'; fileName: string }
  | {
      kind: 'sending' | 'paused';
      upload: VideoUpload;
      progress: Progress;
      secondsLeft: number | null;
    }
  | { kind: 'done'; course: Course };

export interface DeskState {
  stage: Stage;
  /** Every upload of this course that is not finished, the one being sent included. */
  open: readonly VideoUpload[];
  problem: string | null;
  /** For a screen reader: what just happened, when nothing else on the page says it. */
  said: string;
}

export interface DeskTools extends UploadApi {
  start: (body: CreateVideoUploadBody) => Promise<Answer<VideoUpload>>;
  cancel: (uploadId: string) => Promise<Answer<unknown>>;
  /** Runs the work, or answers null when another tab is sending the same upload. */
  alone: <T>(uploadId: string, work: () => Promise<T>) => Promise<T | null>;
  wait: RunOptions['wait'];
  now: () => number;
}

// The file and what was sent are fine: once the person is signed in again, it carries on.
const CAN_CARRY_ON = 'unauthenticated';

const progressOf = (upload: VideoUpload): Progress => ({
  phase: 'sending',
  sentBytes: Math.min(upload.receivedParts.length * upload.partSize, upload.byteSize),
  totalBytes: upload.byteSize,
  waiting: null,
});

/** One page's uploads: the file being sent, and those left open earlier. React only draws it. */
export class UploadDesk {
  #state: DeskState;
  #listeners = new Set<() => void>();
  #run: AbortController | null = null;
  #ended: Promise<unknown> = Promise.resolve();
  #file: File | null = null;
  #left = false;

  constructor(
    private readonly tools: DeskTools,
    found: readonly VideoUpload[],
  ) {
    this.#state = { stage: { kind: 'choosing' }, open: found, problem: null, said: '' };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#left = false;
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) {
        // The page is gone: stop sending. What was sent stays on the LMS.
        this.#left = true;
        this.#run?.abort();
      }
    };
  };

  readonly state = (): DeskState => this.#state;

  #set(change: Partial<DeskState>): void {
    this.#state = { ...this.#state, ...change };
    this.#listeners.forEach((listener) => listener());
  }

  #refuse(problem: string): void {
    this.#set({ stage: { kind: 'choosing' }, problem });
  }

  #drop(uploadId: string): void {
    forget(uploadId);
    this.#set({ open: this.#state.open.filter((upload) => upload.uploadId !== uploadId) });
  }

  /** A file was chosen: checks it, then carries on with its upload or starts one. */
  readonly choose = async (file: File): Promise<void> => {
    this.#set({ stage: { kind: 'starting', fileName: file.name }, problem: null, said: '' });
    const wrong = await problemWith(file);
    if (wrong) {
      this.#refuse(fileProblemText(wrong));
      return;
    }
    const known = uploadOf(file, this.#state.open);
    if (known) {
      await this.#carryOn(known, file);
      return;
    }
    const started = await this.tools.start({ fileName: file.name.trim(), byteSize: file.size });
    if (!started.ok) {
      this.#refuse(refusalText(started.code));
      return;
    }
    remember(started.data.uploadId, file);
    this.#set({ open: [...this.#state.open, started.data] });
    await this.#send(started.data, file);
  };

  /** Asks what the LMS has by now: another tab or a lost answer may have changed it. */
  async #carryOn(upload: VideoUpload, file: File): Promise<void> {
    const now = await this.tools.read(upload.uploadId);
    if (now.ok) {
      await this.#send(now.data, file);
      return;
    }
    if (now.code === 'not_found') {
      this.#settle(upload, await whatBecameOf(this.tools, upload.uploadId));
      return;
    }
    this.#refuse(refusalText(now.code));
  }

  async #send(upload: VideoUpload, file: File): Promise<void> {
    if (this.#left) {
      return;
    }
    const mine = new AbortController();
    this.#run = mine;
    this.#file = file;
    const { tools } = this;
    const pace = createPace();
    const show = (progress: Progress, secondsLeft: number | null) =>
      this.#set({ stage: { kind: 'sending', upload, progress, secondsLeft }, problem: null });
    show(progressOf(upload), null);
    // A paused run may still wait for an answer, and holds the lock that keeps other tabs out.
    await this.#ended;
    const running = tools.alone(upload.uploadId, () =>
      runUpload({
        upload,
        file,
        api: tools,
        wait: tools.wait,
        signal: mine.signal,
        onProgress: (progress) => {
          if (!mine.signal.aborted) {
            show(progress, pace.secondsLeft(tools.now(), progress.sentBytes, progress.totalBytes));
          }
        },
      }),
    );
    this.#ended = running.catch(() => null);
    const end = await running;
    if (!mine.signal.aborted) {
      this.#settle(upload, end);
    }
  }

  #settle(upload: VideoUpload, end: RunEnd | null): void {
    if (end === null) {
      this.#refuse(C.elsewhere);
      return;
    }
    if (end.kind === 'done') {
      this.#drop(upload.uploadId);
      this.#set({ stage: { kind: 'done', course: end.course }, problem: null });
      return;
    }
    if (end.kind === 'stopped') {
      if (end.code === CAN_CARRY_ON && this.#state.stage.kind === 'sending') {
        this.#pauseWith(refusalText(end.code));
        return;
      }
      if (hasEnded(end.code)) {
        this.#drop(upload.uploadId);
      }
      this.#refuse(refusalText(end.code));
    }
  }

  #pauseWith(problem: string | null): void {
    const { stage } = this.#state;
    if (stage.kind === 'sending') {
      this.#set({ stage: { ...stage, kind: 'paused', secondsLeft: null }, problem });
    }
  }

  readonly pause = (): void => {
    this.#run?.abort();
    this.#pauseWith(null);
  };

  readonly resume = async (): Promise<void> => {
    const { stage } = this.#state;
    if (stage.kind === 'paused' && this.#file) {
      this.#set({ stage: { kind: 'starting', fileName: stage.upload.fileName }, problem: null });
      await this.#carryOn(stage.upload, this.#file);
    }
  };

  /** Removes what was sent. The course stays as it is. */
  readonly cancel = async (uploadId: string): Promise<void> => {
    const { stage } = this.#state;
    const isMine =
      (stage.kind === 'sending' || stage.kind === 'paused') && stage.upload.uploadId === uploadId;
    if (isMine) {
      this.pause();
    }
    const answer = await this.tools.cancel(uploadId);
    // Not found is what was asked for: it is gone.
    if (!answer.ok && answer.code !== 'not_found') {
      this.#set({ problem: C.notCancelled });
      return;
    }
    this.#drop(uploadId);
    this.#set({
      problem: null,
      said: C.cancelled,
      ...(isMine ? { stage: { kind: 'choosing' } } : {}),
    });
  };
}
