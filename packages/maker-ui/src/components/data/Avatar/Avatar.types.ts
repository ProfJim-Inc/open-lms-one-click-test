import type { HTMLAttributes, ReactNode, Ref } from 'react';

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The person's name, or their email when they have none; its initials are drawn. */
  name: string;
  /** Drawn instead of the initials, such as an `img`. */
  picture?: ReactNode;
  ref?: Ref<HTMLSpanElement>;
}
