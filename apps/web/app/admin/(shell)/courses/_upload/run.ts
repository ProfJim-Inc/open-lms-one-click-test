import type { VideoUpload } from '@open-lms/contracts';
import type { Course } from '../../../../_api/course-shape';
import type { Answer, UploadApi } from './api';
import { whatBecameOf, type RunEnd } from './ending';
import { createPatience, reasonOf, type Waiting } from './passing';

export interface Progress {
  phase: 'sending' | 'checking';
  sentBytes: number;
  totalBytes: number;
  waiting: Waiting | null;
}

export interface RunOptions {
  upload: VideoUpload;
  file: Blob;
  api: UploadApi;
  /** Waits that long, or less when the connection comes back. */
  wait: (ms: number, signal: AbortSignal) => Promise<void>;
  onProgress: (progress: Progress) => void;
  signal: AbortSignal;
}

const AT_ONCE = 3;
const FIRST_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 30_000;
const CHECK_AGAIN_MS = 3000;
// Without an answer this often, ask whether the upload is still there at all.
const ASK_AFTER = 3;

const waitFor = (tries: number): number =>
  Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** Math.min(tries - 1, 10));

export const partBytes = (upload: VideoUpload, partNumber: number): number =>
  Math.min(upload.partSize, upload.byteSize - (partNumber - 1) * upload.partSize);

export function missingParts({ partCount, receivedParts }: VideoUpload): number[] {
  const there = new Set(receivedParts);
  return Array.from({ length: partCount }, (_, index) => index + 1).filter((n) => !there.has(n));
}

/** Counts what has gone: whole parts, and what has left of the ones on their way. */
function meter({ upload, onProgress }: RunOptions) {
  const whole = new Set(upload.receivedParts);
  const partly = new Map<number, number>();
  let waiting: Waiting | null = null;
  let phase: Progress['phase'] = 'sending';
  const tell = () => {
    const done = [...whole].reduce((sum, part) => sum + partBytes(upload, part), 0);
    const moving = [...partly.values()].reduce((sum, bytes) => sum + bytes, 0);
    onProgress({ phase, sentBytes: done + moving, totalBytes: upload.byteSize, waiting });
  };
  return {
    tell,
    moved: (part: number, bytes: number) => {
      partly.set(part, Math.min(bytes, partBytes(upload, part)));
      waiting = null;
      tell();
    },
    lost: (part: number, why: Waiting) => {
      partly.delete(part);
      waiting = why;
      tell();
    },
    arrived: (part: number) => {
      partly.delete(part);
      whole.add(part);
      waiting = null;
      tell();
    },
    checking: (why: Waiting | null) => {
      phase = 'checking';
      waiting = why;
      tell();
    },
    sendingAgain: (parts: readonly number[]) => {
      parts.forEach((part) => whole.delete(part));
      phase = 'sending';
      tell();
    },
  };
}
type Meter = ReturnType<typeof meter>;

/** Sends one part until it is there. Returns the code that says it never will be. */
async function sendPart(options: RunOptions, part: number, count: Meter): Promise<string | null> {
  const { upload, file, api, wait, signal } = options;
  const start = (part - 1) * upload.partSize;
  const bytes = file.slice(start, start + partBytes(upload, part));
  const mayPass = createPatience();
  for (let tries = 1; !signal.aborted; tries += 1) {
    const answer = await api.send(
      { uploadId: upload.uploadId, partNumber: part, bytes },
      (sent) => count.moved(part, sent),
      signal,
    );
    if (signal.aborted) {
      break;
    }
    if (answer.ok) {
      count.arrived(part);
      return null;
    }
    if (!mayPass(answer.code)) {
      return answer.code;
    }
    count.lost(part, reasonOf(answer.code));
    if (tries % ASK_AFTER === 0 && (await isGone(options))) {
      return 'not_found';
    }
    await wait(waitFor(tries), signal);
  }
  return null;
}

async function isGone({ api, upload }: RunOptions): Promise<boolean> {
  const answer = await api.read(upload.uploadId);
  return !answer.ok && answer.code === 'not_found';
}

/** Sends the parts, a few at a time. The first that can never arrive stops the others. */
async function sendParts(
  options: RunOptions,
  parts: readonly number[],
  count: Meter,
): Promise<string | null> {
  const stop = new AbortController();
  const signal = AbortSignal.any([options.signal, stop.signal]);
  const queue = [...parts];
  let refused: string | null = null;
  const worker = async () => {
    for (let part = queue.shift(); part !== undefined && !signal.aborted; part = queue.shift()) {
      const code = await sendPart({ ...options, signal }, part, count);
      if (code !== null) {
        refused ??= code;
        stop.abort();
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return refused;
}

type Next = { end: RunEnd } | { missing: number[] } | { again: Waiting | null };
type Patience = ReturnType<typeof createPatience>;

const afterRefusal = (code: string, mayPass: Patience): Next =>
  mayPass(code) ? { again: reasonOf(code) } : { end: { kind: 'stopped', code } };

/** What a refused "complete" means, which only the upload itself can tell. */
async function afterConflict({ api, upload }: RunOptions, mayPass: Patience): Promise<Next> {
  const answer = await api.read(upload.uploadId);
  if (!answer.ok && answer.code === 'not_found') {
    const end = await whatBecameOf(api, upload.uploadId);
    return end.kind === 'stopped' ? afterRefusal(end.code, mayPass) : { end };
  }
  if (!answer.ok) {
    return afterRefusal(answer.code, mayPass);
  }
  if (answer.data.state === 'completing') {
    return { again: null };
  }
  const missing = missingParts(answer.data);
  return missing.length > 0 ? { missing } : { end: { kind: 'stopped', code: 'conflict' } };
}

async function nextAfter(
  options: RunOptions,
  answer: Answer<Course>,
  mayPass: Patience,
): Promise<Next> {
  if (answer.ok) {
    return { end: { kind: 'done', course: answer.data } };
  }
  if (answer.code === 'conflict') {
    return afterConflict(options, mayPass);
  }
  return afterRefusal(answer.code, mayPass);
}

/** Has the API check the file. A lost answer is asked for again: that is safe to do. */
async function finish(options: RunOptions, count: Meter): Promise<RunEnd | number[]> {
  const { api, upload, wait, signal } = options;
  let mayPass = createPatience();
  count.checking(null);
  while (!signal.aborted) {
    const next = await nextAfter(options, await api.complete(upload.uploadId), mayPass);
    if ('end' in next) {
      return next.end;
    }
    if ('missing' in next) {
      return next.missing;
    }
    if (next.again === null) {
      // The LMS itself said that it is still checking: refusals before that are over.
      mayPass = createPatience();
    }
    count.checking(next.again);
    await wait(CHECK_AGAIN_MS, signal);
  }
  return { kind: 'left' };
}

/**
 * Takes an upload from where it is to a course that plays it: sends the parts that are missing,
 * then has the file checked. A lost connection is waited out, however long it takes.
 */
export async function runUpload(options: RunOptions): Promise<RunEnd> {
  const count = meter(options);
  count.tell();
  let parts = missingParts(options.upload);
  for (;;) {
    const refused = await sendParts(options, parts, count);
    // Not found is also what a second browser hears once the first has sent everything.
    if (refused !== null && refused !== 'not_found') {
      return { kind: 'stopped', code: refused };
    }
    const result = options.signal.aborted
      ? ({ kind: 'left' } as const)
      : await finish(options, count);
    if (!Array.isArray(result)) {
      return result;
    }
    parts = result;
    count.sendingAgain(parts);
  }
}
