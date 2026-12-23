// Node's File can be read; jsdom's cannot.
// @vitest-environment node
import type { VideoUpload } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aVideo } from '../../../../../../test/courses';
import type { Answer } from '../api';
import { UploadDesk, type DeskTools, type Stage } from '../desk';
import { remember } from '../same-file';
import { UPLOAD_COPY as C } from '../upload-copy';

const MP4 = '\0\0\0\x18ftypisom';
const file = (name = 'talk.mp4', lastModified = 1000, body = MP4 + 'x'.repeat(11)) =>
  new File([body], name, { lastModified });
const upload = (over: Partial<VideoUpload> = {}): VideoUpload => ({
  uploadId: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
  courseId: '22222222-2222-4222-8222-222222222201',
  fileName: 'talk.mp4',
  byteSize: 23,
  partSize: 8,
  partCount: 3,
  receivedParts: [],
  state: 'uploading',
  expiresAt: '2026-12-23T10:00:00.000Z',
  ...over,
});
const no = (code: string) => ({ ok: false, code }) as const;

function deskWith(over: Partial<DeskTools> = {}, found: VideoUpload[] = []) {
  const sent: number[] = [];
  const tools: DeskTools = {
    start: vi.fn(async () => ({ ok: true, data: upload() }) as const),
    cancel: vi.fn(async () => ({ ok: true, data: null }) as const),
    read: vi.fn(async () => ({ ok: true, data: found[0] ?? upload() }) as const),
    complete: async () => ({ ok: true, data: aVideo() }),
    send: async ({ partNumber }) => {
      sent.push(partNumber);
      return { ok: true, data: null };
    },
    alone: (_id, work) => work(),
    wait: async () => undefined,
    now: () => 0,
    ...over,
  };
  const desk = new UploadDesk(tools, found);
  const leave = desk.subscribe(() => undefined);
  return { desk, tools, sent, leave, stage: (): Stage => desk.state().stage };
}
/** A send that only ends when it is stopped, as over a slow line. */
const never: DeskTools['send'] = (_part, _onSent, signal) =>
  new Promise<Answer<null>>((resolve) => {
    signal.addEventListener('abort', () => resolve(no('unreachable')));
  });

beforeEach(() => {
  const notes = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => notes.get(key) ?? null,
    setItem: (key: string, value: string) => void notes.set(key, value),
    removeItem: (key: string) => void notes.delete(key),
  };
  vi.stubGlobal('window', { localStorage });
});
afterEach(() => vi.unstubAllGlobals());

describe('choosing a file', () => {
  it('sends it and ends with the course it is now in', async () => {
    const { desk, tools, sent, stage } = deskWith();
    await desk.choose(file());
    expect(tools.start).toHaveBeenCalledWith({ fileName: 'talk.mp4', byteSize: 23 });
    expect(sent.sort()).toEqual([1, 2, 3]);
    expect(stage()).toMatchObject({ kind: 'done', course: { title: 'Renewal call practice' } });
    expect(desk.state().open).toEqual([]);
  });

  it.each([
    ['a text file named .mp4', file('talk.mp4', 1, 'only some words'), /not an MP4 or WebM/],
    ['an iPhone .mov', file('talk.mov', 1, '\0\0\0\x14ftypqt  '), /QuickTime/],
    ['an empty file', file('talk.mp4', 1, ''), /empty/],
  ])('refuses %s without telling the LMS', async (_name, chosen, why) => {
    const { desk, tools, stage } = deskWith();
    await desk.choose(chosen);
    expect(desk.state().problem).toMatch(why);
    expect(stage().kind).toBe('choosing');
    expect(tools.start).not.toHaveBeenCalled();
  });

  it('says the file is over the limit before any part is sent', async () => {
    const { desk, sent } = deskWith({ start: async () => no('payload_too_large') });
    await desk.choose(file());
    expect(desk.state().problem).toMatch(/over the size this LMS takes/);
    expect(sent).toEqual([]);
  });

  it('takes a refused file off the list, so it is not offered again', async () => {
    const { desk } = deskWith({ complete: async () => no('video_unreadable') });
    await desk.choose(file());
    expect(desk.state().problem).toMatch(/cannot be played here/);
    expect(desk.state().open).toEqual([]);
  });
});

describe('coming back after the tab was closed', () => {
  const half = upload({ receivedParts: [1, 3] });

  it('carries on with the same file, sending only what is missing', async () => {
    const { desk, tools, sent, stage } = deskWith({}, [half]);
    remember(half.uploadId, file());
    await desk.choose(file());
    expect(tools.start).not.toHaveBeenCalled();
    expect(sent).toEqual([2]);
    expect(stage().kind).toBe('done');
  });

  it('carries on in another browser too, which has no note of the file', async () => {
    const { desk, tools } = deskWith({}, [half]);
    await desk.choose(file());
    expect(tools.start).not.toHaveBeenCalled();
  });

  it.each([
    ['of another size', file('talk.mp4', 1000, `${MP4}longer than it was`)],
    ['with another name', file('other.mp4')],
    ['changed since', file('talk.mp4', 2000)],
  ])('starts anew for a file %s: its parts do not fit the old ones', async (_name, chosen) => {
    const { desk, tools } = deskWith({}, [half]);
    remember(half.uploadId, file());
    await desk.choose(chosen);
    expect(tools.start).toHaveBeenCalledTimes(1);
  });

  it('says so when a day passed and the upload is gone', async () => {
    const gone = async () => no('not_found');
    const { desk } = deskWith({ read: gone, complete: gone }, [half]);
    await desk.choose(file());
    expect(desk.state().problem).toMatch(/no longer there/);
    expect(desk.state().open).toEqual([]);
  });

  it('is done when another browser finished it meanwhile', async () => {
    const { desk, sent, stage } = deskWith({ read: async () => no('not_found') }, [half]);
    await desk.choose(file());
    expect(stage().kind).toBe('done');
    expect([sent, desk.state().open]).toEqual([[], []]);
  });

  it.each([
    ['unreachable', /could not be reached/],
    ['unauthenticated', /Sign in again/],
  ])('does not call it gone when the LMS answers %s to that question', async (code, why) => {
    const { desk, stage } = deskWith(
      { read: async () => no('not_found'), complete: async () => no(code) },
      [half],
    );
    await desk.choose(file());
    expect(desk.state().problem).toMatch(why);
    expect(stage().kind).toBe('choosing');
    expect(desk.state().open).toHaveLength(1);
  });

  it('says that the course may be made of modules now', async () => {
    const all = { ...half, receivedParts: [1, 2, 3] };
    const { desk } = deskWith({ complete: async () => no('conflict') }, [all]);
    await desk.choose(file());
    expect(desk.state().problem).toMatch(/divided into modules/);
    expect(desk.state().open).toHaveLength(1);
  });

  it('says that storage may be full when no upload can be started', async () => {
    const { desk } = deskWith({ start: async () => no('storage_unavailable') });
    await desk.choose(file());
    expect(desk.state().problem).toMatch(/storage may be full/);
  });
});

describe('two uploads at once', () => {
  it('does not send what another tab is sending', async () => {
    const { desk, sent, stage } = deskWith({ alone: async () => null }, [upload()]);
    await desk.choose(file());
    expect(desk.state().problem).toBe(C.elsewhere);
    expect([sent, stage().kind]).toEqual([[], 'choosing']);
    expect(desk.state().open).toHaveLength(1);
  });

  it('lets a second file be sent beside one left open', async () => {
    const { desk, tools } = deskWith({}, [
      upload({ uploadId: 'aaaaaaaa-8f0e-4d5e-9a57-2f1f8f0c0a11', fileName: 'first.mp4' }),
    ]);
    await desk.choose(file());
    expect(tools.start).toHaveBeenCalledTimes(1);
    expect(desk.state().open.map(({ fileName }) => fileName)).toEqual(['first.mp4']);
  });
});

describe('pausing, cancelling and leaving', () => {
  it('stops sending when paused, and carries on with the same file', async () => {
    let send = never;
    const { desk, stage } = deskWith({ send: (...args) => send(...args) });
    void desk.choose(file());
    await vi.waitFor(() => expect(stage().kind).toBe('sending'));
    desk.pause();
    expect(stage().kind).toBe('paused');
    send = async () => ({ ok: true, data: null });
    await desk.resume();
    expect(stage().kind).toBe('done');
  });

  it('pauses when the session ends, so signing in elsewhere is enough to carry on', async () => {
    let send: DeskTools['send'] = async () => no('unauthenticated');
    const { desk, stage } = deskWith({ send: (...args) => send(...args) });
    await desk.choose(file());
    expect(stage().kind).toBe('paused');
    expect(desk.state().problem).toMatch(/Sign in again in another tab/);
    send = async () => ({ ok: true, data: null });
    await desk.resume();
    expect(stage().kind).toBe('done');
  });

  it('keeps an upload that a proxy stops, to carry on once its limit is raised', async () => {
    const { desk, stage } = deskWith({ send: async () => no('over_limit') });
    await desk.choose(file());
    expect(stage().kind).toBe('choosing');
    expect(desk.state().problem).toMatch(/let uploads of 9 MB at a time through/);
    expect(desk.state().open).toHaveLength(1);
  });

  it('keeps an upload that a proxy refuses, and says who can let it through', async () => {
    const { desk, stage } = deskWith({ send: async () => no('blocked') });
    await desk.choose(file());
    expect(stage().kind).toBe('choosing');
    expect(desk.state().problem).toMatch(/in front of this LMS/);
    expect(desk.state().open).toHaveLength(1);
  });

  it('does not take its own paused run, still waiting for an answer, for another tab', async () => {
    let held = false;
    const alone: DeskTools['alone'] = async (_id, work) => {
      if (held) {
        return null;
      }
      held = true;
      return work().finally(() => (held = false));
    };
    let answerLate = () => undefined as void;
    const late = new Promise<Answer<VideoUpload>>((resolve) => {
      answerLate = () => resolve({ ok: true, data: upload() });
    });
    const read = vi.fn<DeskTools['read']>().mockReturnValueOnce(late);
    read.mockResolvedValue({ ok: true, data: upload() });
    let send: DeskTools['send'] = async () => no('internal');
    const wait = () => new Promise<void>((later) => setTimeout(later, 1));
    const { desk, stage } = deskWith({ alone, read, wait, send: (...args) => send(...args) });
    void desk.choose(file());
    await vi.waitFor(() => expect(read).toHaveBeenCalled());
    desk.pause();
    send = async () => ({ ok: true, data: null });
    const resumed = desk.resume();
    await new Promise((later) => setTimeout(later, 5));
    answerLate();
    await resumed;
    expect(desk.state().problem).toBeNull();
    expect(stage().kind).toBe('done');
  });

  it('cancels the one being sent, and says so', async () => {
    const { desk, tools, stage } = deskWith({ send: never });
    void desk.choose(file());
    await vi.waitFor(() => expect(stage().kind).toBe('sending'));
    await desk.cancel(upload().uploadId);
    expect(tools.cancel).toHaveBeenCalledWith(upload().uploadId);
    expect(desk.state()).toMatchObject({
      stage: { kind: 'choosing' },
      open: [],
      said: C.cancelled,
    });
  });

  it('keeps an upload that could not be cancelled', async () => {
    const { desk } = deskWith({ cancel: async () => no('conflict') }, [upload()]);
    await desk.cancel(upload().uploadId);
    expect(desk.state().problem).toBe(C.notCancelled);
    expect(desk.state().open).toHaveLength(1);
  });

  it('stops sending when the page is left', async () => {
    let signal: AbortSignal | undefined;
    const { desk, leave, stage } = deskWith({
      send: (part, onSent, given) => {
        signal = given;
        return never(part, onSent, given);
      },
    });
    void desk.choose(file());
    await vi.waitFor(() => expect(stage().kind).toBe('sending'));
    leave();
    expect(signal?.aborted).toBe(true);
  });

  it('does not start sending after the page was left meanwhile', async () => {
    let answer: (value: Answer<VideoUpload>) => void = () => undefined;
    const start = () => new Promise<Answer<VideoUpload>>((resolve) => (answer = resolve));
    const { desk, sent, leave } = deskWith({ start });
    const choosing = desk.choose(file());
    await vi.waitFor(() => expect(answer.length).toBe(1));
    leave();
    answer({ ok: true, data: upload() });
    await choosing;
    expect(sent).toEqual([]);
  });
});
