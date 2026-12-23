// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { zipFile } from '../../../../../../test/zip';
import { MAX_PACKAGE_BYTES } from '../../../../../_api/package-kind';
import { lookAt } from '../look';

const SCORM = ['imsmanifest.xml', 'index.html', 'media/one.png'];

describe('lookAt', () => {
  it('tells a SCORM package from a cmi5 one by the file at its top level', async () => {
    expect(await lookAt(zipFile(SCORM))).toEqual({ ok: true, kind: 'scorm' });
    expect(await lookAt(zipFile(['index.html', 'cmi5.xml']))).toEqual({ ok: true, kind: 'cmi5' });
  });

  it('takes a zip that has both for SCORM', async () => {
    const both = zipFile(['cmi5.xml', 'imsmanifest.xml']);
    expect(await lookAt(both)).toEqual({ ok: true, kind: 'scorm' });
  });

  it('reads past a comment at the end', async () => {
    const commented = zipFile(SCORM, { comment: 'Made with a course tool. PK' });
    expect(await lookAt(commented)).toEqual({ ok: true, kind: 'scorm' });
  });

  it('reads a signed zip', async () => {
    expect(await lookAt(zipFile(SCORM, { signed: true }))).toEqual({ ok: true, kind: 'scorm' });
  });

  it('reads a zip written in the large format', async () => {
    expect(await lookAt(zipFile(SCORM, { zip64: true }))).toEqual({ ok: true, kind: 'scorm' });
  });

  it.each(['course/imsmanifest.xml', 'my course/cmi5.xml'])(
    'knows a folder that was zipped whole: %s',
    async (name) => {
      const wrapped = zipFile([name, '__MACOSX/course/._index.html']);
      expect(await lookAt(wrapped)).toEqual({ ok: false, problem: 'folder' });
    },
  );

  it.each([
    [['index.html', 'Thumbs.db']],
    [['IMSMANIFEST.XML']],
    [['a/b/imsmanifest.xml']],
    [['old-imsmanifest.xml']],
    [[]],
  ])('refuses a zip that is not a package: %j', async (names) => {
    expect(await lookAt(zipFile(names))).toEqual({ ok: false, problem: 'not_package' });
  });

  it('refuses a file that is not a zip, or only half of one', async () => {
    const text = new File(['a course, in words'], 'course.zip');
    expect(await lookAt(text)).toEqual({ ok: false, problem: 'not_zip' });
    const whole = zipFile(SCORM);
    const half = new File([whole.slice(0, whole.size - 30)], 'course.zip');
    expect(await lookAt(half)).toEqual({ ok: false, problem: 'not_zip' });
    const tail = new File([whole.slice(60)], 'course.zip');
    expect(await lookAt(tail)).toEqual({ ok: false, problem: 'not_zip' });
  });

  it('refuses an empty file, and one over the size before reading it', async () => {
    expect(await lookAt(new File([], 'course.zip'))).toEqual({ ok: false, problem: 'empty' });
    const big = zipFile(SCORM);
    Object.defineProperty(big, 'size', { value: MAX_PACKAGE_BYTES + 1 });
    expect(await lookAt(big)).toEqual({ ok: false, problem: 'too_big' });
  });

  it('says when the file can no longer be read', async () => {
    const gone = zipFile(SCORM);
    gone.slice = () => {
      throw new DOMException('gone', 'NotReadableError');
    };
    expect(await lookAt(gone)).toEqual({ ok: false, problem: 'unreadable' });
  });
});
