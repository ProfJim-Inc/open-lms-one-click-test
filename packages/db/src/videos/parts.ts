import { type VideoRow } from './uploads.js';

type Sizes = Pick<VideoRow, 'byteSize' | 'partSize'>;

export const partCountOf = (video: Sizes): number => Math.ceil(video.byteSize / video.partSize);

/** The bytes a part must have: the part size, and the remainder for the last one. */
export function partBytes(video: Sizes, part: number): number {
  const last = partCountOf(video);
  return part === last ? video.byteSize - (last - 1) * video.partSize : video.partSize;
}
