import type { SxProps, Theme } from '@mui/material/styles';
import type { HTMLAttributes, ReactNode, Ref } from 'react';

export interface PanelCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Styles merged onto the inner card (the surface with the corner and shadow). */
  innerSx?: SxProps<Theme>;
  /** Styles merged onto the outer spacing wrapper. */
  outerSx?: SxProps<Theme>;
  /** Ref to the inner card. */
  ref?: Ref<HTMLDivElement>;
}
