import { boxesIn, childOf, payloadOf, type Box } from './boxes.js';
import { audioObjectType } from './esds.js';
import { Refused, type ByteSource } from './source.js';

// Baseline, Main and High: what every browser decodes. High 10 and 4:2:2 are not.
const H264_PROFILES = new Set([66, 77, 100]);
const AUDIO_ENTRIES = new Set(['mp4a', 'Opus', '.mp3']);
// AAC (MPEG-4, MPEG-2 profiles) and MP3 (MPEG-1, MPEG-2).
const AUDIO_OBJECTS = new Set([0x40, 0x66, 0x67, 0x68, 0x69, 0x6b]);
// Bytes of a VisualSampleEntry and an AudioSampleEntry before their own boxes start.
const VISUAL_ENTRY_BYTES = 78;
const AUDIO_ENTRY_BYTES = 28;
const MAX_ESDS_BYTES = 1024;
const MAX_TRACKS = 32;

/** The first sample entry of a track's `stsd`: its four-letter code and where it sits. */
async function sampleEntry(file: ByteSource, trak: Box): Promise<Box | undefined> {
  const stsd = await childOf(file, trak, 'mdia', 'minf', 'stbl', 'stsd');
  if (!stsd || stsd.end - stsd.start <= 8) {
    return undefined;
  }
  const { value } = await boxesIn(file, { start: stsd.start + 8, end: stsd.end }).next();
  return value as Box | undefined;
}

async function handlerOf(file: ByteSource, trak: Box): Promise<string | undefined> {
  const hdlr = await childOf(file, trak, 'mdia', 'hdlr');
  return hdlr && (await payloadOf(file, hdlr, 12)).toString('latin1', 8, 12);
}

const notPlayable = (what: string) =>
  new Refused('codec', `Browsers cannot play ${what}; export the video as H.264 with AAC audio`);

async function videoCodec(file: ByteSource, entry: Box): Promise<string> {
  if (entry.type === 'av01') {
    return 'av01';
  }
  if (entry.type !== 'avc1' && entry.type !== 'avc3') {
    throw notPlayable(`video coded as "${entry.type.trim()}"`);
  }
  const inside = { start: entry.start + VISUAL_ENTRY_BYTES, end: entry.end };
  const avcC = await childOf(file, inside, 'avcC');
  const config = avcC && (await payloadOf(file, avcC, 4));
  if (config?.length !== 4 || !H264_PROFILES.has(config[1])) {
    throw notPlayable('this H.264 profile');
  }
  return `${entry.type}.${config.toString('hex', 1, 4)}`;
}

async function audioCodec(file: ByteSource, entry: Box): Promise<string> {
  if (!AUDIO_ENTRIES.has(entry.type)) {
    throw notPlayable(`audio coded as "${entry.type.trim()}"`);
  }
  if (entry.type !== 'mp4a') {
    return entry.type === 'Opus' ? 'opus' : 'mp3';
  }
  const inside = { start: entry.start + AUDIO_ENTRY_BYTES, end: entry.end };
  const esds = await childOf(file, inside, 'esds');
  const object = esds && audioObjectType((await payloadOf(file, esds, MAX_ESDS_BYTES)).subarray(4));
  if (object === undefined || !AUDIO_OBJECTS.has(object)) {
    throw notPlayable('this kind of MP4 audio');
  }
  return `mp4a.${object.toString(16)}`;
}

/** The codecs of every picture and sound track, refusing any that browsers do not play. */
export async function trackCodecs(file: ByteSource, moov: Box): Promise<string[]> {
  const codecs: string[] = [];
  let tracks = 0;
  let pictures = 0;
  for await (const trak of boxesIn(file, moov)) {
    if (trak.type !== 'trak') {
      continue;
    }
    tracks += 1;
    if (tracks > MAX_TRACKS) {
      throw notPlayable('a file with this many tracks');
    }
    const handler = await handlerOf(file, trak);
    const entry = await sampleEntry(file, trak);
    if (handler === 'vide' && entry) {
      pictures += 1;
      codecs.push(await videoCodec(file, entry));
    } else if (handler === 'soun' && entry) {
      codecs.push(await audioCodec(file, entry));
    }
  }
  if (pictures === 0) {
    throw new Refused('not_a_video', 'The file has no picture, only sound or nothing at all');
  }
  return codecs;
}
