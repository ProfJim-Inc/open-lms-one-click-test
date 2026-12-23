import type { HTMLAttributes, Ref } from 'react';

export interface MediaBandProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Image, or a looping clip when the path ends in .mp4, .webm, .mov or .m4v. */
  src?: string;
  /** A still the clip shows while it buffers. */
  poster?: string;
  /** Defaults to 16:9. */
  aspectRatio?: string;
  /** Ceiling for a card in a viewport-capped dialog; the media is cropped, never narrowed. */
  maxHeight?: string;
  /** Holds a clip on its first frame. Defaults to the reduced-motion preference. */
  reducedMotion?: boolean;
  ref?: Ref<HTMLDivElement>;
}

export type MediaBandStatus = 'loading' | 'ready' | 'failed';
