import { MAX_VIDEO_SECONDS } from '@open-lms/contracts';
import { type ProbedVideo } from '@open-lms/db';
import { probeMp4 } from './mp4.js';
import { sniffContainer, SNIFF_BYTES } from './sniff.js';
import { inBlocks, Refused, type ByteSource } from './source.js';
import { probeWebm } from './webm.js';

export { sniffContainer, SNIFF_BYTES } from './sniff.js';
export { Refused, type ByteSource } from './source.js';

/**
 * What a stored file is, how it is coded and how long it lasts, read from the file itself.
 * Throws `Refused` for a file browsers would not play or whose length is out of range.
 */
export async function probeVideo(file: ByteSource): Promise<ProbedVideo> {
  const source = inBlocks(file);
  const head = await source.read(0, Math.min(SNIFF_BYTES, file.size));
  const container = sniffContainer(head);
  if (!container) {
    throw new Refused('not_a_video', 'Only MP4 and WebM files can be uploaded');
  }
  const found = await (container === 'mp4' ? probeMp4(source) : probeWebm(source));
  const durationSeconds = Math.max(1, Math.round(found.seconds));
  if (!Number.isFinite(found.seconds) || durationSeconds > MAX_VIDEO_SECONDS) {
    throw new Refused('too_long', 'A video can last a day at most');
  }
  return { contentType: found.contentType, codecs: found.codecs.join(','), durationSeconds };
}
