import type { JSX } from 'react';
import { useBusyClick } from '../../internal';
import { Spinner } from '../Spinner';
import { IconButtonRoot } from './IconButton.styles';
import type { IconButtonProps } from './IconButton.types';

const SPINNER_SIZE = { sm: 'xs', md: 'sm', lg: 'md' } as const;

/** Square icon-only action with a required accessible name; wraps cleanly in a Tooltip. */
export function IconButton({
  variant = 'ghost',
  size = 'sm',
  loading = false,
  type = 'button',
  children,
  onClick,
  ...rest
}: IconButtonProps): JSX.Element {
  const handleClick = useBusyClick(loading, onClick);
  return (
    <IconButtonRoot
      {...rest}
      type={type}
      variant={variant}
      size={size}
      data-variant={variant}
      aria-busy={loading || undefined}
      onClick={handleClick}
    >
      {loading ? <Spinner size={SPINNER_SIZE[size]} /> : children}
    </IconButtonRoot>
  );
}
