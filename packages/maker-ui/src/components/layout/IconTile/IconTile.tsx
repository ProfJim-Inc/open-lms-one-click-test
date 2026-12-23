import type { JSX } from 'react';
import { TileRoot } from './IconTile.styles';
import type { IconTileProps } from './IconTile.types';

/** Small teal-wash square behind a card icon; decorative, so the card's text names it. */
export function IconTile({ children, size = 32, style, ...rest }: IconTileProps): JSX.Element {
  return (
    <TileRoot {...rest} aria-hidden="true" style={{ width: size, height: size, ...style }}>
      {children}
    </TileRoot>
  );
}
