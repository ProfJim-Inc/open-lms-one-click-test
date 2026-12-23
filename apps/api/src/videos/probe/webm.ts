import { type Found } from './mp4.js';
import { Refused, unreadable, type ByteSource } from './source.js';

// WebM keeps its length and tracks before the pictures, so the start of the file is enough.
const HEAD_BYTES = 1024 * 1024;
const MAX_NAME_BYTES = 64;

const ID = {
  ebml: 0x1a45dfa3,
  docType: 0x4282,
  segment: 0x18538067,
  info: 0x1549a966,
  timecodeScale: 0x2ad7b1,
  duration: 0x4489,
  tracks: 0x1654ae6b,
  trackEntry: 0xae,
  trackType: 0x83,
  codecId: 0x86,
  cluster: 0x1f43b675,
} as const;

const VIDEO = new Map([
  ['V_VP8', 'vp8'],
  ['V_VP9', 'vp9'],
  ['V_AV1', 'av01'],
]);
const AUDIO = new Map([
  ['A_OPUS', 'opus'],
  ['A_VORBIS', 'vorbis'],
]);
const KIND = { video: 1, audio: 2 } as const;

interface Element {
  id: number;
  start: number;
  /** Undefined for an element of unknown size, which runs to the end of its parent. */
  end: number | undefined;
}

/** A variable-length number: the first byte says how many follow. `keepMarker` for an id. */
function varint(bytes: Buffer, at: number, keepMarker: boolean) {
  const first = bytes[at];
  if (first === undefined || first === 0) {
    return undefined;
  }
  const length = Math.clz32(first) - 23;
  if (at + length > bytes.length) {
    return undefined;
  }
  let value = keepMarker ? first : first & (0xff >> length);
  let allOnes = (first & (0xff >> length)) === 0xff >> length;
  for (let i = 1; i < length; i += 1) {
    const next = bytes[at + i];
    value = value * 256 + next;
    allOnes &&= next === 0xff;
  }
  return { value, length, unknown: !keepMarker && allOnes };
}

function elementAt(bytes: Buffer, at: number, limit: number): Element | undefined {
  const id = varint(bytes, at, true);
  const size = id && varint(bytes, at + id.length, false);
  if (!id || !size) {
    return undefined;
  }
  const start = at + id.length + size.length;
  if (!size.unknown && start + size.value > limit) {
    throw unreadable('an element is larger than what holds it');
  }
  return { id: id.value, start, end: size.unknown ? undefined : start + size.value };
}

/** The elements in `bytes[from, to)`, stopping at the first the caller says is enough. */
function* elementsIn(bytes: Buffer, from: number, to: number): Generator<Element> {
  for (let at = from; at < to;) {
    const element = elementAt(bytes, at, to);
    if (!element) {
      return;
    }
    yield element;
    if (element.end === undefined) {
      return;
    }
    at = element.end;
  }
}

function unsigned(bytes: Buffer, element: Element): number {
  let value = 0;
  for (let i = element.start; i < (element.end ?? element.start); i += 1) {
    value = value * 256 + bytes[i];
  }
  return value;
}

/** A name such as a codec's. It ends at the first zero byte, if there is one. */
function name(bytes: Buffer, { start, end = start }: Element): string {
  if (end - start > MAX_NAME_BYTES) {
    throw unreadable('a name in it is too long');
  }
  return bytes.toString('latin1', start, end).split('\0', 1)[0];
}

function float(bytes: Buffer, element: Element): number {
  const length = (element.end ?? element.start) - element.start;
  if (length === 4) {
    return bytes.readFloatBE(element.start);
  }
  if (length === 8) {
    return bytes.readDoubleBE(element.start);
  }
  throw unreadable('its length is not written as WebM writes it');
}

function secondsOf(bytes: Buffer, info: Element): number {
  let scale = 1_000_000;
  let duration: number | undefined;
  for (const element of elementsIn(bytes, info.start, info.end ?? bytes.length)) {
    if (element.id === ID.timecodeScale) {
      scale = unsigned(bytes, element);
    } else if (element.id === ID.duration) {
      duration = float(bytes, element);
    }
  }
  if (duration === undefined || !(duration > 0) || scale <= 0) {
    throw new Refused(
      'duration',
      'The file does not say how long it is, as recordings made in a browser often do not; convert it to MP4 first',
    );
  }
  return (duration * scale) / 1e9;
}

function trackAt(bytes: Buffer, entry: Element): { type: number; codec: string } {
  const track = { type: 0, codec: '' };
  for (const element of elementsIn(bytes, entry.start, entry.end ?? bytes.length)) {
    if (element.id === ID.trackType) {
      track.type = unsigned(bytes, element);
    } else if (element.id === ID.codecId) {
      track.codec = name(bytes, element);
    }
  }
  return track;
}

function playable(codecs: ReadonlyMap<string, string>, codec: string): string {
  const known = codecs.get(codec);
  if (!known) {
    throw new Refused(
      'codec',
      `Browsers cannot play "${codec}" in a WebM; export the video as MP4 with H.264`,
    );
  }
  return known;
}

/** Of the picture and sound tracks, in the file's order; other tracks do not matter. */
function trackCodecs(bytes: Buffer, tracks: Element): string[] {
  const found = [...elementsIn(bytes, tracks.start, tracks.end ?? bytes.length)]
    .filter((entry) => entry.id === ID.trackEntry)
    .map((entry) => trackAt(bytes, entry))
    .filter(({ type }) => type === KIND.video || type === KIND.audio);
  const codecs = found.map(({ type, codec }) =>
    playable(type === KIND.video ? VIDEO : AUDIO, codec),
  );
  if (!found.some(({ type }) => type === KIND.video)) {
    throw new Refused('not_a_video', 'The file has no picture, only sound or nothing at all');
  }
  return codecs;
}

/** The segment of a WebM file, which holds all the rest. */
function segmentOf(bytes: Buffer, fileSize: number): Element {
  // Sizes are checked against the file, of which only the start is in memory.
  const [ebml, segment] = elementsIn(bytes, 0, fileSize);
  if (ebml?.id !== ID.ebml || segment?.id !== ID.segment) {
    throw new Refused('not_a_video', 'Only MP4 and WebM files can be uploaded');
  }
  const docType = [...elementsIn(bytes, ebml.start, ebml.end ?? bytes.length)].find(
    (element) => element.id === ID.docType,
  );
  if (!docType || name(bytes, docType) !== 'webm') {
    throw new Refused(
      'not_a_video',
      'Only MP4 and WebM files can be uploaded, not other Matroska files',
    );
  }
  return segment;
}

/** Finds the first of each wanted element inside the segment, before the pictures start. */
function headersOf(bytes: Buffer, fileSize: number): { info?: Element; tracks?: Element } {
  const segment = segmentOf(bytes, fileSize);
  const found: { info?: Element; tracks?: Element } = {};
  for (const element of elementsIn(bytes, segment.start, segment.end ?? fileSize)) {
    if (element.id === ID.cluster) {
      break;
    }
    if (element.id === ID.info) {
      found.info ??= element;
    }
    if (element.id === ID.tracks) {
      found.tracks ??= element;
    }
  }
  return found;
}

const isWhole = (bytes: Buffer, element: Element | undefined): element is Element =>
  element?.end !== undefined && element.end <= bytes.length;

export async function probeWebm(source: ByteSource): Promise<Found> {
  const head = await source.read(0, Math.min(HEAD_BYTES, source.size));
  const { info, tracks } = headersOf(head, source.size);
  if (!isWhole(head, info) || !isWhole(head, tracks)) {
    throw unreadable('its description is not at the start of the file');
  }
  return {
    contentType: 'video/webm',
    codecs: trackCodecs(head, tracks),
    seconds: secondsOf(head, info),
  };
}
