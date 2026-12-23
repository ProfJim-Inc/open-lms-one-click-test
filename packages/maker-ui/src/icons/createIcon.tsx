import type { JSX } from 'react';

export interface IconProps {
  /** Square size in px; defaults to 16. */
  size?: number;
  /** Stroke width; defaults to 1.8. */
  strokeWidth?: number;
}

/** A Maker line icon component, carrying the glyph name it draws. */
export interface MakerIconComponent {
  (props: IconProps): JSX.Element;
  displayName: string;
  iconName: string;
}

/** The component name for a glyph: `close` → `CloseIcon`. */
export const iconComponentName = (name: string): string =>
  `${name.charAt(0).toUpperCase()}${name.slice(1)}Icon`;

/** Builds a decorative 24px-grid stroke icon, always hidden from assistive tech. */
export function createIcon(name: string, path: string): MakerIconComponent {
  function Icon({ size = 16, strokeWidth = 1.8 }: IconProps): JSX.Element {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        data-icon={name}
      >
        <path d={path} />
      </svg>
    );
  }
  Icon.displayName = iconComponentName(name);
  Icon.iconName = name;
  return Icon;
}
