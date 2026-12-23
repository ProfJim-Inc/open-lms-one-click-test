// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { anAddedPackage, COURSE_ID } from '../../../../../../test/courses';
import { itemId, moduleId, theModules } from '../../../../../../test/modules';
import { zipFile } from '../../../../../../test/zip';
import { runPackage, type PackageRun, type PackageState } from '../run';
import type { SendEnd, SendPackage } from '../send';

const SCORM = zipFile(['imsmanifest.xml', 'index.html']);
const CMI5 = zipFile(['cmi5.xml', 'index.html']);

const target = () => Promise.resolve({ courseId: COURSE_ID });

/** Runs one upload whose sending goes half way, all the way, then ends as told. */
async function run(end: SendEnd, given: Partial<PackageRun> = {}) {
  const heard: PackageState[] = [];
  const send = vi.fn<SendPackage>(async ({ file }, onSent) => {
    onSent(file.size / 2);
    onSent(file.size);
    return end;
  });
  await runPackage({
    has: 'nothing',
    into: 'course',
    target,
    file: SCORM,
    send,
    now: () => 0,
    signal: new AbortController().signal,
    onChange: (state) => heard.push(state),
    ...given,
  });
  return { heard, send, stages: heard.map(({ stage }) => stage.kind), last: heard.at(-1) };
}
const refusal = (code: string, problems: string[] = []): SendEnd => ({ ok: false, code, problems });

describe('uploading a package', () => {
  it('looks inside, sends, waits for the check, and is done', async () => {
    const added = anAddedPackage();
    const { stages, last, heard } = await run({ ok: true, added });
    expect(stages).toEqual(['looking', 'sending', 'sending', 'checking', 'done']);
    expect(last?.stage).toEqual({ kind: 'done', added });
    expect(heard[2]?.stage).toMatchObject({ sent: { totalBytes: SCORM.size } });
  });

  it.each([
    ['scorm', SCORM],
    ['cmi5', CMI5],
  ] as const)('sends a %s package to the address of its kind', async (kind, file) => {
    const { send } = await run({ ok: true, added: anAddedPackage() }, { file });
    expect(send.mock.calls[0]?.[0]).toEqual({ courseId: COURSE_ID, kind, file });
  });

  it('sends it to its place in the course', async () => {
    const place = { kind: 'module', id: moduleId(1) } as const;
    const stored = { itemId: itemId(9), course: theModules() };
    const onStored = vi.fn();
    const { send, stages } = await run(
      { ok: true, added: anAddedPackage(), stored },
      { into: 'module', target: () => Promise.resolve({ courseId: COURSE_ID, place }), onStored },
    );
    expect(send.mock.calls[0]?.[0]).toMatchObject({ courseId: COURSE_ID, place });
    expect(stages.slice(0, 3)).toEqual(['looking', 'saving', 'sending']);
    expect(onStored).toHaveBeenCalledExactlyOnceWith(stored);
  });

  it('sends nothing when there is no place for it', async () => {
    const nowhere = () => Promise.resolve(null);
    const { send } = await run(refusal('x'), { into: 'module', target: nowhere });
    expect(send).not.toHaveBeenCalled();
  });

  it('looks at the course before it says that no answer came', async () => {
    const onLost = vi.fn(() => Promise.resolve());
    await run(refusal('forbidden'), { onLost });
    expect(onLost).not.toHaveBeenCalled();
    const { last } = await run(refusal('unreachable'), { onLost });
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(last?.refused?.reasons[0]).toMatch(/may be in the course already/);
  });

  it('sends nothing when the file is not a package', async () => {
    const { send, last } = await run(refusal('x'), { file: zipFile(['course/cmi5.xml']) });
    expect(send).not.toHaveBeenCalled();
    expect(last).toEqual({
      stage: { kind: 'choosing' },
      refused: { fileName: 'course.zip', reasons: [expect.stringMatching(/inside a folder/)] },
    });
  });

  it('goes back to choosing with every reason of a refusal', async () => {
    const { last } = await run(refusal('package_refused', ['no_sco', 'launch_file_missing']));
    expect(last?.stage.kind).toBe('choosing');
    expect(last?.refused?.reasons).toHaveLength(2);
  });

  it.each([
    ['video', /keeps its type/],
    ['scorm', /Someone else/],
    ['nothing', /Someone else/],
  ] as const)('explains a conflict on a course that has %s', async (has, text) => {
    const { last } = await run(refusal('conflict'), { has });
    expect(last?.refused?.reasons[0]).toMatch(text);
  });

  it('says nothing more once it was stopped', async () => {
    const stop = new AbortController();
    const onChange = vi.fn();
    const send: SendPackage = async (_what, onSent) => {
      stop.abort();
      onSent(1);
      return refusal('unreachable');
    };
    await runPackage({
      has: 'nothing',
      into: 'course',
      target,
      file: SCORM,
      send,
      now: () => 0,
      signal: stop.signal,
      onChange,
    });
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
