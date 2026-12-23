import type { HTMLAttributes, ReactNode, Ref } from 'react';

export interface ShellAccountProps extends HTMLAttributes<HTMLSpanElement> {
  /** Full name, "Sam Adeyemi". */
  name: string;
  /** Role label under the name, "Admin". */
  role?: string;
  /** Replaces the initials, such as an `img`; drawn decoratively. */
  avatar?: ReactNode;
  /** Avatar only; name and role stay for assistive tech. Defaults to true on phone. */
  compact?: boolean;
  ref?: Ref<HTMLSpanElement>;
}
