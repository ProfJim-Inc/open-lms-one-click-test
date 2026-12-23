import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import type { ButtonSize } from '../Button';

export type IconButtonVariant = 'ghost' | 'secondary' | 'primary' | 'danger';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  /** Required accessible name; the icon itself is decorative. */
  'aria-label': string;
  /** The icon to draw. */
  children: ReactNode;
  /** ghost (default, toolbar icon), or the Button weights. */
  variant?: IconButtonVariant;
  /** Square side: sm 32, md 40, lg 48. Defaults to sm. */
  size?: ButtonSize;
  /** Pending: a spinner replaces the icon, `aria-busy`, clicks ignored. */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}
