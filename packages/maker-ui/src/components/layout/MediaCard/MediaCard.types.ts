import type { CardProps } from '@mui/material/Card';
import type { ElementType, MouseEvent, ReactNode } from 'react';

export interface MediaCardProps extends Omit<CardProps, 'title' | 'onClick' | 'children'> {
  /** Picture url. Decorative: the title names the card. */
  image: string;
  title: ReactNode;
  /** What the thing is, such as "Video": small capitals under a line, with `meta` across from it. */
  label?: ReactNode;
  /** At the foot of the card, such as "Published": across from `label`, or alone. */
  meta?: ReactNode;
  /** A line under the label and the meta, such as "412 learners · 64% done". */
  note?: ReactNode;
  /**
   * A proportion from 0 to 1, drawn as a bar at the very foot (clamped). Say it in `meta` or `note`.
   * Null keeps the bar's room empty, so the card lines up with neighbours that draw one.
   */
  progress?: number | null;
  /** Makes the whole card a link. */
  href?: string;
  /** Makes the whole card a button when there is no `href`. */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** Element for a linked card, such as a router Link. Defaults to `a`. */
  linkComponent?: ElementType;
}
