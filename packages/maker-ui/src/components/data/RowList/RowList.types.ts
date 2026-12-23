import type { ElementType, HTMLAttributes, MouseEvent, ReactNode, Ref } from 'react';
import type { LozengeTone } from '../Lozenge';

export interface RowListItem {
  /** Stable key. */
  key: string;
  /** The row's name; with `href` or `onClick` it names the link or button too. */
  title: ReactNode;
  /** One line under the title. */
  caption?: ReactNode;
  /** Decorative glyph in a 32px tinted tile before the text. */
  icon?: ReactNode;
  /** The tile's tint. Defaults to `neutral`. */
  iconTone?: LozengeTone;
  /** A proportion from 0 to 1, drawn as a bar under the title (clamped). */
  meter?: number;
  /** Something after the text, such as a `Lozenge`. */
  badge?: ReactNode;
  /** The row's figure, right-aligned in tabular numerals. */
  value?: ReactNode;
  /** Makes the row a link (with a chevron). */
  href?: string;
  /** Makes the row a button (with a chevron) when there is no `href`. */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}

export interface RowListProps extends Omit<HTMLAttributes<HTMLUListElement>, 'children'> {
  items: readonly RowListItem[];
  /** Element for linked rows, such as a router Link. Defaults to `a`. */
  linkComponent?: ElementType;
  ref?: Ref<HTMLUListElement>;
}
