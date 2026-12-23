import type { JSX } from 'react';
import type { IconProps, MakerIconComponent } from './createIcon';
import * as icons from './glyphs';

type NameOf<K> = K extends `${infer N}Icon` ? Uncapitalize<N> : never;

/** Every glyph name, derived from the icon exports (`CloseIcon` → `close`). */
export type MakerIconName = NameOf<keyof typeof icons>;

export interface MakerIconProps extends IconProps {
  /** Which glyph to draw. */
  name: MakerIconName;
}

const BY_NAME = new Map<string, MakerIconComponent>(
  Object.values(icons).map((icon) => [icon.iconName, icon]),
);

/** Every glyph name, for docs and tests. */
export const ICON_NAMES = [...BY_NAME.keys()] as readonly MakerIconName[];

/**
 * Draws a glyph chosen at runtime. Prefer the named components (`<CloseIcon />`);
 * use this only when the glyph comes from data.
 */
export function MakerIcon({ name, ...props }: MakerIconProps): JSX.Element {
  const Icon = BY_NAME.get(name) as MakerIconComponent;
  return <Icon {...props} />;
}
