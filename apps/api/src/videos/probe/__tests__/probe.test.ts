import { describe, expect, it } from 'vitest';
import {
  aac,
  box,
  ftyp,
  h264,
  largeBox,
  mehd,
  mp4,
  mvhd,
  pictures,
  sound,
  webm,
  webmTrack,
} from '../__tests__/media-bytes.js';
import { probeVideo, Refused, sniffContainer, type ByteSource } from '../index.js';
import { probeMp4 } from '../mp4.js';
import { inBlocks } from '../source.js';

const sourceOf = (bytes: Buffer, size = bytes.length) => {
  const reads: [number, number][] = [];
  const source: ByteSource = {
    size,
    read: (offset, length) => {
      reads.push([offset, length]);
      return Promise.resolve(bytes.subarray(offset, offset + length));
    },
  };
  return { source, reads };
};
const fragments = (first: number) => Buffer.concat([mvhd(first), box('mvex')]);
const probe = (bytes: Buffer) => probeVideo(sourceOf(bytes).source);

async function reasonFor(bytes: Buffer): Promise<string> {
  const failure: unknown = await probe(bytes).then(
    () => undefined,
    (err: unknown) => err,
  );
  return failure instanceof Refused ? failure.reason : `not refused: ${String(failure)}`;
}

describe('an MP4', () => {
  it('is read for its type, codecs and length', async () => {
    expect(await probe(mp4())).toEqual({
      contentType: 'video/mp4',
      codecs: 'avc1.64001f,mp4a.40',
      durationSeconds: 60,
    });
  });

  it('is read the same with its header at the end, without reading the pictures', async () => {
    const media = largeBox('mdat', Buffer.alloc(3_000_000));
    const { source, reads } = sourceOf(mp4({ moovFirst: false, media }));
    expect((await probeVideo(source)).durationSeconds).toBe(60);
    expect(reads.reduce((sum, [, length]) => sum + length, 0)).toBeLessThan(200_000);
  });

  it.each([
    ['a 64-bit length', mvhd(7200, 90_000, 1), 7200],
    ['a length in fragments', Buffer.concat([mvhd(0), mehd(95)]), 95],
    ['a first fragment much shorter than all', Buffer.concat([mvhd(4), mehd(3600)]), 3600],
    ['less than half a second', mvhd(0.2), 1],
    ['a part of a second', mvhd(10.6), 11],
    ['a whole day', mvhd(86_400, 1), 86_400],
  ])('has %s', async (_, header, seconds) => {
    expect((await probe(mp4({ header }))).durationSeconds).toBe(seconds);
  });

  it.each([
    ['H.264 Baseline', [h264(66)]],
    ['H.264 Main', [h264(77)]],
    ['H.264 with headers in the stream', [h264(100, 'avc3')]],
    ['AV1', [pictures('av01')]],
    ['MP3 sound', [h264(), aac(0x6b)]],
    ['Opus sound', [h264(), sound('Opus')]],
    ['no sound', [h264()]],
  ])('may have %s', async (_, tracks) => {
    expect((await probe(mp4({ tracks }))).contentType).toBe('video/mp4');
  });

  it.each([
    ['HEVC pictures', [pictures('hvc1')], 'codec'],
    ['ten-bit H.264', [h264(110)], 'codec'],
    ['4:2:2 H.264', [h264(122)], 'codec'],
    ['H.264 that does not name its profile', [pictures('avc1')], 'codec'],
    ['Dolby sound', [h264(), sound('ac-3')], 'codec'],
    ['an unknown kind of MP4 sound', [h264(), aac(0xa9)], 'codec'],
    ['MP4 sound without its description', [h264(), sound('mp4a')], 'codec'],
    ['only sound', [aac()], 'not_a_video'],
    ['no tracks', [], 'not_a_video'],
  ])('is refused with %s', async (_, tracks, reason) => {
    expect(await reasonFor(mp4({ tracks }))).toBe(reason);
  });

  it.each([
    ['QuickTime', mp4({ brand: ftyp('qt  ', 'isom') }), 'not_a_video'],
    ['a brand no browser knows', mp4({ brand: ftyp('XXXX') }), 'not_a_video'],
    ['no length at all', mp4({ header: mvhd(0) }), 'duration'],
    ['only the length of its first fragment', mp4({ header: fragments(4) }), 'duration'],
    ['a time scale of zero', mp4({ header: mvhd(0, 0) }), 'duration'],
    ['a length over a day', mp4({ header: mvhd(86_401, 1) }), 'too_long'],
    ['no header', Buffer.concat([ftyp(), box('mdat', Buffer.alloc(9))]), 'unreadable'],
    ['an end cut off', mp4({ moovFirst: false }).subarray(0, -10), 'unreadable'],
  ])('is refused as %s', async (_, bytes, reason) => {
    expect(await reasonFor(bytes)).toBe(reason);
  });

  it.each([
    ['larger than the file', 0x7fffffff],
    ['smaller than its own header', 7],
  ])('is refused when a box inside is %s', async (_, size) => {
    const bytes = mp4();
    bytes.writeUInt32BE(size, bytes.indexOf('mvhd') - 4);
    expect(await reasonFor(bytes)).toBe('unreadable');
  });

  it('may have a very large header, of which little is read at a time', async () => {
    const samples = box('stsz', Buffer.alloc(30_000_000));
    const { source, reads } = sourceOf(mp4({ tracks: [samples, h264()] }));
    expect((await probeVideo(source)).durationSeconds).toBe(60);
    expect(Math.max(...reads.map(([, length]) => length))).toBeLessThanOrEqual(65_536);
    expect(reads.length).toBeLessThan(10);
  });

  it('is found before thousands of fragments are looked at', async () => {
    const media = Buffer.concat(Array.from({ length: 5000 }, () => box('moof', Buffer.alloc(99))));
    const { source, reads } = sourceOf(mp4({ media }));
    expect((await probeVideo(source)).durationSeconds).toBe(60);
    expect(reads.length).toBeLessThan(5);
  });

  it.each([
    ['boxes', Buffer.concat(Array.from({ length: 20_000 }, () => box('free')))],
    ['tracks', mp4({ tracks: Array.from({ length: 40 }, () => h264()) })],
  ])('is refused with far too many %s', async (_, bytes) => {
    expect(await reasonFor(Buffer.concat([ftyp(), bytes]))).not.toContain('not refused');
  });

  it('is refused once it has asked for too many reads', async () => {
    const far = Buffer.concat(Array.from({ length: 12 }, () => box('free', Buffer.alloc(70_000))));
    const { source } = sourceOf(Buffer.concat([ftyp(), far]));
    await expect(probeMp4(inBlocks(source, 10))).rejects.toThrow('more reading');
  });
});

// Trimming the zeros off this with a pattern took hours and stopped the whole API.
const LONG_NAME = `V_VP9${'\0'.repeat(500_000)}x`;

describe('a WebM', () => {
  it('may end its names with zeros', async () => {
    const tracks = [webmTrack(1, 'V_VP9\0\0')];
    expect((await probe(webm({ docType: 'webm\0', tracks }))).codecs).toBe('vp9');
  });

  it('is read for its type, codecs and length', async () => {
    expect(await probe(webm())).toEqual({
      contentType: 'video/webm',
      codecs: 'vp9,opus',
      durationSeconds: 60,
    });
  });

  it('may have a segment of unknown size', async () => {
    expect((await probe(webm({ open: true }))).durationSeconds).toBe(60);
  });

  it('may be far larger than the part of it that is read', async () => {
    const small = webm({ open: true });
    const large = Buffer.concat([small, Buffer.alloc(9_000_000)]);
    const { source, reads } = sourceOf(large);
    expect((await probeVideo(source)).durationSeconds).toBe(60);
    expect(reads.reduce((sum, [, length]) => sum + length, 0)).toBeLessThan(5_000_000);
  });

  it.each([
    ['no length, as browser recordings have', webm({ seconds: null }), 'duration'],
    ['a length over a day', webm({ seconds: 86_401 }), 'too_long'],
    ['H.264 inside', webm({ tracks: [webmTrack(1, 'V_MPEG4/ISO/AVC')] }), 'codec'],
    ['FLAC sound', webm({ tracks: [webmTrack(1, 'V_VP8'), webmTrack(2, 'A_FLAC')] }), 'codec'],
    ['only sound', webm({ tracks: [webmTrack(2, 'A_OPUS')] }), 'not_a_video'],
    ['another Matroska type', webm({ docType: 'matroska' }), 'not_a_video'],
    ['its end cut off', webm().subarray(0, 60), 'unreadable'],
    ['an endless codec name', webm({ tracks: [webmTrack(1, LONG_NAME)] }), 'unreadable'],
    ['an endless type', webm({ docType: LONG_NAME }), 'unreadable'],
  ])('is refused with %s', async (_, bytes, reason) => {
    expect(await reasonFor(bytes)).toBe(reason);
  });
});

describe('the first look', () => {
  it.each([
    ['an MP4', mp4(), 'mp4'],
    ['a WebM', webm(), 'webm'],
    ['a QuickTime file', mp4({ brand: ftyp('qt  ') }), undefined],
    ['a web page', Buffer.from('<!doctype html><title>x</title>'), undefined],
    ['a program', Buffer.from('MZ\u0090\u0000\u0003\u0000\u0000\u0000ftyp', 'latin1'), undefined],
    ['almost nothing', Buffer.from([0]), undefined],
  ])('knows %s', async (_, bytes, container) => {
    expect(sniffContainer(bytes)).toBe(container);
    if (!container) {
      expect(await reasonFor(bytes)).toBe('not_a_video');
    }
  });
});
