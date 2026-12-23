import type { HTMLAttributes, ReactNode } from 'react';

export type NoticeTone = 'info' | 'warning' | 'neutral';

export interface NoticeProps extends HTMLAttributes<HTMLDivElement> {
  tone?: NoticeTone;
  /** Leading glyph in the tone's ink; decorative. */
  icon?: ReactNode;
  /** The message; a leading `<b>` reads as its title. */
  children: ReactNode;
  /** One trailing action, such as a small Button. */
  action?: ReactNode;
}
