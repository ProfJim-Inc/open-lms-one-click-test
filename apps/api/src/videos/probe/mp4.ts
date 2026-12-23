import { boxesIn, childOf, payloadOf, type Box } from './boxes.js';
import { trackCodecs } from './mp4-tracks.js';
import { Refused, unreadable, type ByteSource } from './source.js';

/** What a container says about itself, before the rules on length are applied. */
export interface Found {
  contentType: 'video/mp4' | 'video/webm';
  codecs: string[];
  seconds: number;
}

// The brands of MP4 files browsers play. QuickTime (`qt  `) is not one of them everywhere.
const BRANDS = new Set(
  'isom,iso2,iso4,iso5,iso6,mp41,mp42,avc1,M4V ,dash,av01,mp71,msnv,MSNV'.split(','),
);
const MAX_FTYP_BYTES = 1024;

const notAnMp4 = () =>
  new Refused('not_a_video', 'Only MP4 and WebM files can be uploaded; export the video as MP4');

async function checkBrands(file: ByteSource, ftyp: Box): Promise<void> {
  const length = ftyp.end - ftyp.start;
  if (ftyp.type !== 'ftyp' || length < 8 || length > MAX_FTYP_BYTES) {
    throw notAnMp4();
  }
  const words = (await payloadOf(file, ftyp, length)).toString('latin1').match(/[^]{4}/g) ?? [];
  // The second word is a version number.
  const brands = words.filter((_, index) => index !== 1);
  if (brands[0] === 'qt  ' || !brands.some((brand) => BRANDS.has(brand))) {
    throw notAnMp4();
  }
}

/** A box that starts with a version byte: a 64-bit number at `wide` in version 1, else 32-bit. */
function versioned(bytes: Buffer, narrow: number, wide: number): number {
  return bytes[0] === 1 ? Number(bytes.readBigUInt64BE(wide)) : bytes.readUInt32BE(narrow);
}

/**
 * Seconds from the movie header. In a file made of fragments that may cover only the first
 * one, so there the length must be given for all of them together (`mehd`).
 */
async function secondsOf(file: ByteSource, moov: Box): Promise<number> {
  const mvhd = await childOf(file, moov, 'mvhd');
  const header = mvhd && (await payloadOf(file, mvhd, 32));
  if (header?.length !== 32) {
    throw unreadable('it has no movie header');
  }
  const timescale = header.readUInt32BE(header[0] === 1 ? 20 : 12);
  const fragmented = (await childOf(file, moov, 'mvex')) !== undefined;
  const duration = fragmented ? await allFragments(file, moov) : versioned(header, 16, 24);
  if (timescale === 0 || duration === 0 || duration === 0xffffffff) {
    throw new Refused(
      'duration',
      'The file does not say how long it is; export it again as a plain (not fragmented) MP4',
    );
  }
  return duration / timescale;
}

async function allFragments(file: ByteSource, moov: Box): Promise<number> {
  const mehd = await childOf(file, moov, 'mvex', 'mehd');
  const bytes = mehd && (await payloadOf(file, mehd, 12));
  return bytes && bytes.length >= (bytes[0] === 1 ? 12 : 8) ? versioned(bytes, 4, 4) : 0;
}

/** Reads the header boxes of an MP4, wherever `moov` is (start or end), never `mdat`. */
export async function probeMp4(file: ByteSource): Promise<Found> {
  let checked = false;
  for await (const box of boxesIn(file, { start: 0, end: file.size })) {
    if (!checked) {
      await checkBrands(file, box);
      checked = true;
    }
    if (box.type === 'moov') {
      const codecs = await trackCodecs(file, box);
      return { contentType: 'video/mp4', codecs, seconds: await secondsOf(file, box) };
    }
  }
  throw unreadable('it has no movie header');
}
