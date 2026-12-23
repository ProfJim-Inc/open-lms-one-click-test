import { useRef } from 'react';
import type { CSSProperties, JSX } from 'react';
import { mergeRefs, useBusyClick } from '../../internal';
import { Spinner } from '../Spinner';
import { ButtonLabel, ButtonRoot } from './Button.styles';
import type { ButtonProps } from './Button.types';
import { useLockedWidth } from './useLockedWidth';

// A floor, not a fixed width: the button keeps its idle width and grows if the spinner and busy
// label need more, so the busy label is never cut. No percentage cap: inside a parent sized by
// its content, a percentage counts for nothing and the button would shrink.
function lockStyle(style: CSSProperties | undefined, width: number | undefined) {
  return width === undefined ? style : { ...style, minWidth: width };
}

type ContentProps = Pick<ButtonProps, 'busyLabel' | 'startIcon' | 'endIcon' | 'children'> & {
  loading: boolean;
};

/** Spinner or start icon, the label (or the busy label while pending), then the end icon. */
function ButtonContent({ loading, busyLabel, startIcon, endIcon, children }: ContentProps) {
  return (
    <>
      {loading ? <Spinner size="xs" /> : startIcon}
      <ButtonLabel>{loading && busyLabel !== undefined ? busyLabel : children}</ButtonLabel>
      {loading ? null : endIcon}
    </>
  );
}

/** Maker action button: primary, secondary, tertiary or danger, with a pending state. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  busyLabel,
  fullWidth = false,
  edge,
  type = 'button',
  startIcon,
  endIcon,
  children,
  onClick,
  ref,
  style,
  ...rest
}: ButtonProps): JSX.Element {
  const own = useRef<HTMLButtonElement>(null);
  const lockedWidth = useLockedWidth(own, loading);
  const handleClick = useBusyClick(loading, onClick);
  return (
    <ButtonRoot
      {...rest}
      ref={mergeRefs(own, ref)}
      type={type}
      variant={variant}
      size={size}
      fullWidth={fullWidth}
      edge={edge}
      data-variant={variant}
      aria-busy={loading || undefined}
      onClick={handleClick}
      style={lockStyle(style, lockedWidth)}
    >
      <ButtonContent {...{ loading, busyLabel, startIcon, endIcon, children }} />
    </ButtonRoot>
  );
}
