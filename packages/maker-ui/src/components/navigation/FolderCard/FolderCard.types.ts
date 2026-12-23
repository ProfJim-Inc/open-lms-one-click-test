import type { HTMLAttributes, ReactNode } from 'react';

export interface FolderCardProps {
  /** The folder's name: one line, cut with an ellipsis, full name in a tooltip only when cut. */
  name: string;
  /** Opens the folder (the whole open button). */
  onOpen: () => void;
  /** Usually a `Menu` of folder actions, beside the open button. */
  actions?: ReactNode;
  /** Replaces the folder glyph. */
  icon?: ReactNode;
}

export type FolderGridProps = HTMLAttributes<HTMLUListElement>;
