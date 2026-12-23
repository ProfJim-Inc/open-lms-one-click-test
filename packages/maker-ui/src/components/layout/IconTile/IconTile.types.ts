import type { HTMLAttributes, ReactNode, Ref } from 'react';

export interface IconTileProps extends HTMLAttributes<HTMLSpanElement> {
  /** The icon; it takes the tile's teal ink through `currentColor`. */
  children: ReactNode;
  /** Pixel size of the square tile. Defaults to 32, Maker's card icon chip. */
  size?: number;
  ref?: Ref<HTMLSpanElement>;
}
